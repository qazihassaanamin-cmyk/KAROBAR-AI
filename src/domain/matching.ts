import type {
  BankAllocation,
  BankTransaction,
  CourierSettlementLine,
  Order,
  SharedBusinessData,
} from '../types/data'

/**
 * Deterministic order → courier → bank matching engine.
 *
 * No AI is used. Matching is a pure function of stored records and a small
 * configuration object. The engine never over-allocates and never double
 * counts: allocations are capped by the remaining unallocated amount on both
 * the courier settlement line and the bank credit.
 */

export interface MatchingConfig {
  /** Allowed |difference in days| between courier settlement date and bank credit date when amount-matching. */
  dateToleranceDays: number
  /** Orders/courier lines may also be matched by amount when no identifier matches (still requires unique amount). */
  allowAmountMatching: boolean
}

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  dateToleranceDays: 3,
  allowAmountMatching: true,
}

export type MatchRule =
  | 'order_id'
  | 'tracking_number'
  | 'consignment_number'
  | 'settlement_reference'
  | 'amount_and_date'
  | 'amount_courier_and_date'
  | 'manual'

export type MatchConfidence = 'auto_confirmed' | 'needs_review' | 'manual'

export interface ProposedMatch {
  /** Courier settlement line matched to an order (courier stage). */
  courierSettlementLineId:
    string
  orderId?: string
  courierName: string
  rule: MatchRule
  confidence: MatchConfidence
  matchedFields: string[]
  explanation: string
}

export interface ProposedBankAllocation {
  bankTransactionId: string
  courierSettlementLineId?: string
  orderId?: string
  allocatedMinor: number
  rule: MatchRule
  confidence: MatchConfidence
  matchedFields: string[]
  explanation: string
}

export interface MatchingRunResult {
  orderMatches: ProposedMatch[]
  bankMatches: ProposedBankAllocation[]
  /** Items that need human review (ambiguous candidates / unmatched). */
  reviewQueue: ReviewCandidate[]
  /** Courier lines with no matching order. */
  unmatchedCourierLines: string[]
  /** Orders with no courier settlement line. */
  ordersMissingCourierRecord: string[]
  /** Bank credits not fully allocated after matching. */
  unmatchedBankTransactions: Array<{ bankTransactionId: string; remainingMinor: number }>
  /** Courier lines still short of a full bank credit after matching. */
  unpaidCourierLines: Array<{ courierSettlementLineId: string; remainingMinor: number }>
}

export interface ReviewCandidate {
  kind: 'ambiguous_order' | 'ambiguous_bank' | 'unmatched_courier' | 'unmatched_bank'
  id: string
  candidates: Array<{ id: string; reason: string; score: number }>
  amountMinor: number
  explanation: string
}

const normalize = (value: string | undefined | null) => (value ?? '').trim().toLowerCase()

function sameCurrency(a: string, b: string): boolean {
  return a.trim().toUpperCase() === b.trim().toUpperCase()
}

function daysBetween(a: string | undefined, b: string | undefined): number | null {
  if (!a || !b) return null
  const left = Date.parse(`${a}T00:00:00Z`)
  const right = Date.parse(`${b}T00:00:00Z`)
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null
  return Math.abs(Math.round((left - right) / 86_400_000))
}

function allocatedToLine(allocations: BankAllocation[], lineId: string): number {
  return allocations
    .filter((allocation) => allocation.courierSettlementLineId === lineId)
    .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0)
}

function allocatedFromBank(allocations: BankAllocation[], bankId: string): number {
  return allocations
    .filter((allocation) => allocation.bankTransactionId === bankId)
    .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0)
}

// ---------------------------------------------------------------------------
// Stage 1: order ↔ courier settlement line
// ---------------------------------------------------------------------------

function orderIdentifiers(order: Order): Array<{ field: string; value: string }> {
  const ids: Array<{ field: string; value: string }> = []
  if (normalize(order.id)) ids.push({ field: 'order_id', value: normalize(order.id) })
  if (normalize(order.trackingNumber)) ids.push({ field: 'tracking_number', value: normalize(order.trackingNumber) })
  if (normalize(order.consignmentNumber)) ids.push({ field: 'consignment_number', value: normalize(order.consignmentNumber) })
  return ids
}

function lineIdentifiers(line: CourierSettlementLine): Array<{ field: string; value: string }> {
  const ids: Array<{ field: string; value: string }> = []
  if (normalize(line.orderId)) ids.push({ field: 'order_id', value: normalize(line.orderId) })
  if (normalize(line.trackingNumber)) ids.push({ field: 'tracking_number', value: normalize(line.trackingNumber) })
  if (normalize(line.consignmentNumber)) ids.push({ field: 'consignment_number', value: normalize(line.consignmentNumber) })
  return ids
}

function matchLineToOrder(
  line: CourierSettlementLine,
  orders: Order[],
  config: MatchingConfig,
): { match?: ProposedMatch; candidate?: ReviewCandidate } {
  const eligibleOrders = orders.filter((order) => order.currency === line.currency && order.status !== 'cancelled')

  // 1) Identifier rules in strict priority order. Only a *unique* match is confirmed.
  const rules: Array<{ rule: MatchRule; field: string }> = [
    { rule: 'order_id', field: 'order_id' },
    { rule: 'tracking_number', field: 'tracking_number' },
    { rule: 'consignment_number', field: 'consignment_number' },
  ]
  const lineIdSet = lineIdentifiers(line)
  for (const { rule, field } of rules) {
    const lineValue = lineIdSet.find((entry) => entry.field === field)?.value
    if (!lineValue) continue
    const matching = eligibleOrders.filter((order) => orderIdentifiers(order).some((entry) => entry.field === field && entry.value === lineValue))
    if (matching.length === 1) {
      const order = matching[0]
      return {
        match: {
          courierSettlementLineId: line.id,
          orderId: order.id,
          courierName: line.courierName,
          rule,
          confidence: 'auto_confirmed',
          matchedFields: [field],
          explanation: `Matched courier line ${line.courierName} to order ${order.id} by exact ${field.replace('_', ' ')} "${lineValue}".`,
        },
      }
    }
    if (matching.length > 1) {
      return {
        candidate: {
          kind: 'ambiguous_order',
          id: line.id,
          amountMinor: line.reportedNetMinor,
          candidates: matching.map((order) => ({ id: order.id, reason: `Shares ${field} "${lineValue}"`, score: 90 })),
          explanation: `Courier line matches ${matching.length} orders by ${field.replace('_', ' ')}; requires manual review.`,
        },
      }
    }
  }

  // 2) Amount-based candidate matching (only when enabled). Unique amount → candidate for review
  //    (amount-only is never auto-confirmed because equal amounts are common).
  if (config.allowAmountMatching) {
    const sameAmount = eligibleOrders.filter(
      (order) => order.expectedNetSettlementMinor === line.reportedNetMinor || order.expectedNetSettlementMinor === line.expectedNetMinor,
    )
    if (sameAmount.length === 1) {
      const order = sameAmount[0]
      const lineDate = line.settlementDate ?? order.dispatchDate ?? order.orderDate
      const delta = daysBetween(lineDate, order.dispatchDate ?? order.orderDate)
      const withinTolerance = delta === null || delta <= Math.max(config.dateToleranceDays, 30)
      if (!withinTolerance) {
        return {
          candidate: {
            kind: 'ambiguous_order',
            id: line.id,
            amountMinor: line.reportedNetMinor,
            candidates: [{ id: order.id, reason: 'Amount matches but date is outside tolerance', score: 40 }],
            explanation: `Amount matches order ${order.id} but the date is outside the tolerance window; requires manual review.`,
          },
        }
      }
      return {
        candidate: {
          kind: 'ambiguous_order',
          id: line.id,
          amountMinor: line.reportedNetMinor,
          candidates: [{ id: order.id, reason: 'Unique amount match (no identifier)', score: 60 }],
          explanation: `Amount matches order ${order.id} uniquely but no identifier matched — shown for manual review.`,
        },
      }
    }
    if (sameAmount.length > 1) {
      return {
        candidate: {
          kind: 'ambiguous_order',
          id: line.id,
          amountMinor: line.reportedNetMinor,
          candidates: sameAmount.map((order) => ({ id: order.id, reason: 'Same amount', score: 50 })),
          explanation: `Amount matches ${sameAmount.length} orders; requires manual review.`,
        },
      }
    }
  }

  return {
    candidate: {
      kind: 'unmatched_courier',
      id: line.id,
      amountMinor: line.reportedNetMinor,
      candidates: [],
      explanation: `Courier line ${line.orderId ?? line.id} (${line.courierName}) does not match any recorded order.`,
    },
  }
}

// ---------------------------------------------------------------------------
// Stage 2: courier settlement line ↔ bank credit
// ---------------------------------------------------------------------------

function matchBankCredits(
  data: SharedBusinessData,
  config: MatchingConfig,
  existingAllocations: BankAllocation[],
): { matches: ProposedBankAllocation[]; review: ReviewCandidate[]; unmatchedBank: MatchingRunResult['unmatchedBankTransactions']; unpaidLines: MatchingRunResult['unpaidCourierLines'] } {
  const matches: ProposedBankAllocation[] = []
  const review: ReviewCandidate[] = []
  // Track remaining amounts locally so we never over-allocate in a single run.
  const lineRemaining = new Map<string, number>()
  const bankRemaining = new Map<string, number>()
  for (const line of data.courierSettlementLines) {
    lineRemaining.set(line.id, line.reportedNetMinor - allocatedToLine(existingAllocations, line.id))
  }
  for (const bank of data.bankTransactions) {
    if (bank.direction !== 'credit') continue
    bankRemaining.set(bank.id, bank.amountMinor - allocatedFromBank(existingAllocations, bank.id))
  }

  const eligibleBanks = data.bankTransactions.filter((bank) => bank.direction === 'credit' && bank.currency === 'PKR')
  const lines = data.courierSettlementLines

  // 2a) Exact settlement reference match (unique) → auto confirmed.
  for (const bank of eligibleBanks) {
    const bankRemainingValue = bankRemaining.get(bank.id) ?? 0
    if (bankRemainingValue <= 0) continue
    const reference = normalize(bank.settlementReference)
    if (!reference) continue
    const candidates = lines.filter(
      (line) => normalize(line.settlementReference) === reference || normalize(line.batchId?.replace(/^batch-/, '')) === reference || normalize(line.settlementReference ?? undefined) === reference,
    )
    if (candidates.length === 1) {
      const line = candidates[0]
      const lineRemainingValue = lineRemaining.get(line.id) ?? 0
      const allocated = Math.min(bankRemainingValue, lineRemainingValue)
      if (allocated > 0) {
        pushAllocation(matches, {
          bankTransactionId: bank.id,
          courierSettlementLineId: line.id,
          orderId: line.orderId,
          allocatedMinor: allocated,
          rule: 'settlement_reference',
          confidence: allocated === lineRemainingValue && allocated === bankRemainingValue ? 'auto_confirmed' : 'needs_review',
          matchedFields: ['settlement_reference'],
          explanation: `Matched bank credit ${bank.bankReference} to courier line ${line.orderId ?? line.id} by settlement reference "${reference}".`,
        })
        bankRemaining.set(bank.id, bankRemainingValue - allocated)
        lineRemaining.set(line.id, lineRemainingValue - allocated)
      }
    } else if (candidates.length > 1) {
      review.push({
        kind: 'ambiguous_bank',
        id: bank.id,
        amountMinor: bankRemainingValue,
        candidates: candidates.map((line) => ({ id: line.id, reason: `Settlement reference ${reference}`, score: 80 })),
        explanation: `Bank credit ${bank.bankReference} settlement reference matches ${candidates.length} courier lines; requires manual review.`,
      })
    }
  }

  // 2b) Amount match with optional courier + date tolerance. Unique exact remaining amount → candidate.
  for (const bank of eligibleBanks) {
    const bankRemainingValue = bankRemaining.get(bank.id) ?? 0
    if (bankRemainingValue <= 0) continue
    const lineCandidates = lines.filter((line) => {
      const remaining = lineRemaining.get(line.id) ?? 0
      if (remaining <= 0) return false
      if (!sameCurrency(line.currency, bank.currency)) return false
      const exact = remaining === bankRemainingValue
      const partial = bankRemainingValue < remaining && bankRemainingValue > 0
      return exact || partial
    })
    if (!lineCandidates.length) continue
    // Require a unique strongest candidate to propose anything.
    const exactMatches = lineCandidates.filter((line) => (lineRemaining.get(line.id) ?? 0) === bankRemainingValue)
    if (exactMatches.length === 1) {
      const line = exactMatches[0]
      const delta = daysBetween(bank.postedAt, line.settlementDate)
      const withinTolerance = delta !== null && delta <= config.dateToleranceDays
      const courierNote = line.courierName ? `courier ${line.courierName}` : 'courier'
      review.push({
        kind: 'ambiguous_bank',
        id: bank.id,
        amountMinor: bankRemainingValue,
        candidates: [{ id: line.id, reason: withinTolerance ? `Exact amount within ${config.dateToleranceDays}-day tolerance` : 'Exact amount, date outside tolerance', score: withinTolerance ? 65 : 30 }],
        explanation: `Bank credit ${bank.bankReference} (PKR ${(bankRemainingValue / 100).toFixed(2)}) matches the remaining amount of ${courierNote} line ${line.orderId ?? line.id} exactly${delta !== null ? ` (±${delta} day${delta === 1 ? '' : 's'})` : ''}. Amount-based matches require manual confirmation unless uniquely identified.`,
      })
      continue
    }
    if (lineCandidates.length === 1 && bankRemainingValue < (lineRemaining.get(lineCandidates[0].id) ?? 0)) {
      const line = lineCandidates[0]
      review.push({
        kind: 'ambiguous_bank',
        id: bank.id,
        amountMinor: bankRemainingValue,
        candidates: [{ id: line.id, reason: 'Partial amount (less than courier line remaining)', score: 45 }],
        explanation: `Bank credit ${bank.bankReference} is less than the remaining courier line ${line.orderId ?? line.id} and could be a partial credit; requires manual review.`,
      })
    } else if (lineCandidates.length > 1) {
      review.push({
        kind: 'ambiguous_bank',
        id: bank.id,
        amountMinor: bankRemainingValue,
        candidates: lineCandidates.map((line) => ({ id: line.id, reason: 'Amount candidate', score: 35 })),
        explanation: `Bank credit ${bank.bankReference} matches amounts on ${lineCandidates.length} courier lines; requires manual review.`,
      })
    }
  }

  const unmatchedBank = eligibleBanks
    .map((bank) => ({ bankTransactionId: bank.id, remainingMinor: bankRemaining.get(bank.id) ?? 0 }))
    .filter((entry) => entry.remainingMinor > 0)
  const unpaidLines = data.courierSettlementLines
    .map((line) => ({ courierSettlementLineId: line.id, remainingMinor: lineRemaining.get(line.id) ?? 0 }))
    .filter((entry) => entry.remainingMinor > 0)

  return { matches, review, unmatchedBank, unpaidLines }
}

function pushAllocation(target: ProposedBankAllocation[], allocation: ProposedBankAllocation): void {
  // Prevent duplicate allocations of the same (bank, line) within one run.
  const existing = target.find(
    (entry) => entry.bankTransactionId === allocation.bankTransactionId && entry.courierSettlementLineId === allocation.courierSettlementLineId,
  )
  if (existing) {
    existing.allocatedMinor += allocation.allocatedMinor
    return
  }
  target.push(allocation)
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

export function runMatching(
  data: SharedBusinessData,
  config: Partial<MatchingConfig> = {},
  existingAllocations: BankAllocation[] = data.bankAllocations,
): MatchingRunResult {
  const merged: MatchingConfig = { ...DEFAULT_MATCHING_CONFIG, ...config }
  const orderMatches: ProposedMatch[] = []
  const reviewQueue: ReviewCandidate[] = []
  const unmatchedCourierLines: string[] = []
  const matchedOrderIds = new Set<string>()

  for (const line of data.courierSettlementLines) {
    // Never re-match a line that is already fully allocated to a bank credit? We still propose
    // order matches; allocation safety is handled separately.
    const result = matchLineToOrder(line, data.orders, merged)
    if (result.match) {
      orderMatches.push(result.match)
      if (result.match.orderId) matchedOrderIds.add(result.match.orderId)
    }
    if (result.candidate) {
      if (result.candidate.kind === 'unmatched_courier') unmatchedCourierLines.push(line.id)
      reviewQueue.push(result.candidate)
    }
  }

  const ordersMissingCourierRecord = data.orders
    .filter((order) => order.status !== 'cancelled' && !matchedOrderIds.has(order.id) && !data.courierSettlementLines.some((line) => line.orderId === order.id))
    .map((order) => order.id)

  const bankStage = matchBankCredits(data, merged, existingAllocations)
  reviewQueue.push(...bankStage.review)

  return {
    orderMatches,
    bankMatches: bankStage.matches,
    reviewQueue,
    unmatchedCourierLines,
    ordersMissingCourierRecord,
    unmatchedBankTransactions: bankStage.unmatchedBank,
    unpaidCourierLines: bankStage.unpaidLines,
  }
}

/** Summarises remaining unallocated amounts for a single bank credit or courier line. */
export function remainingBankAmount(bank: BankTransaction, allocations: BankAllocation[]): number {
  return Math.max(0, bank.amountMinor - allocatedFromBank(allocations, bank.id))
}

export function remainingCourierLineAmount(line: CourierSettlementLine, allocations: BankAllocation[]): number {
  return Math.max(0, line.reportedNetMinor - allocatedToLine(allocations, line.id))
}
