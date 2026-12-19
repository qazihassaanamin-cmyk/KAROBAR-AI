import { mutateBusinessDataAtomically } from './database'
import type {
  BankAllocation,
  CourierPartner,
  CourierRateCard,
  ImportBatch,
  SharedBusinessData,
} from '../types/data'
import { refreshReconciliationIssues } from '../domain/settlement'
import { runMatching, type MatchingConfig, type MatchingRunResult } from '../domain/matching'

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`
const now = () => new Date().toISOString()

async function mutate(mutator: (data: SharedBusinessData) => void): Promise<SharedBusinessData> {
  return mutateBusinessDataAtomically(data=>{ mutator(data); data.reconciliationIssues=refreshReconciliationIssues(data); return data })
}

export interface CourierImportRow {
  orderId: string
  courierName: string
  batchReference?: string
  trackingNumber?: string
  consignmentNumber?: string
  settlementReference?: string
  actualCourierFeeMinor?: number
  actualReturnFeeMinor?: number
  expectedNetMinor: number
  reportedNetMinor: number
  settlementDate?: string
  sourceImportId: string
  sourceWorksheet: string
  sourceRow: number
}

export interface BankImportRow {
  bankReference: string
  postedDate: string
  amountMinor: number
  currency: 'PKR'
  direction: 'credit' | 'debit'
  settlementReference?: string
  sourceImportId: string
  sourceWorksheet: string
  sourceRow: number
}

export async function importCourierRows(rows: CourierImportRow[], batch: ImportBatch): Promise<void> {
  await mutate((data) => {
    for (const row of rows) {
      const duplicate = data.courierSettlementLines.some((line) =>
        line.orderId === row.orderId && line.reportedNetMinor === row.reportedNetMinor && (line.sourceImportId === row.sourceImportId || (!!row.settlementReference && line.settlementReference === row.settlementReference)))
      if (duplicate) continue

      const id = createId('courier-line')
      data.courierSettlementLines.push({
        id,
        courierName: row.courierName,
        orderId: row.orderId,
        batchId: row.batchReference ? `batch-${row.batchReference}` : undefined,
        trackingNumber: row.trackingNumber,
        consignmentNumber: row.consignmentNumber,
        settlementReference: row.settlementReference,
        actualCourierFeeMinor: row.actualCourierFeeMinor,
        actualReturnFeeMinor: row.actualReturnFeeMinor,
        expectedNetMinor: row.expectedNetMinor,
        reportedNetMinor: row.reportedNetMinor,
        currency: 'PKR',
        settlementDate: row.settlementDate,
        status: row.reportedNetMinor === row.expectedNetMinor ? 'matched' : 'issue',
        sourceImportId: row.sourceImportId,
        sourceWorksheet: row.sourceWorksheet,
        sourceRow: row.sourceRow,
      })

      if (row.batchReference) {
        const batchId = `batch-${row.batchReference}`
        if (!data.settlementBatches.some((item) => item.id === batchId)) {
          data.settlementBatches.push({
            id: batchId,
            reference: row.batchReference,
            courierName: row.courierName,
            reportedTotalMinor: row.reportedNetMinor,
            settlementDate: row.settlementDate,
            currency: 'PKR',
            provenance: 'imported',
          })
        } else {
          const existing = data.settlementBatches.find((item) => item.id === batchId)
          if (existing) existing.reportedTotalMinor += row.reportedNetMinor
        }
      }
    }
    data.importBatches.push(batch)
  })
}

export async function importBankRows(rows: BankImportRow[], batch: ImportBatch): Promise<void> {
  await mutate((data) => {
    for (const row of rows) {
      const duplicate = data.bankTransactions.some((transaction) =>
        transaction.bankReference === row.bankReference && transaction.amountMinor === row.amountMinor && transaction.postedAt === row.postedDate)
      if (duplicate) continue

      data.bankTransactions.push({
        id: createId('bank'),
        bankReference: row.bankReference,
        postedAt: row.postedDate,
        amountMinor: row.amountMinor,
        currency: 'PKR',
        direction: row.direction,
        settlementReference: row.settlementReference,
        provenance: 'imported',
        sourceImportId: row.sourceImportId,
        sourceWorksheet: row.sourceWorksheet,
        sourceRow: row.sourceRow,
      })
    }
    data.importBatches.push(batch)
  })
}

function remainingOnBank(data: SharedBusinessData, bankTransactionId: string): number {
  const bank = data.bankTransactions.find((transaction) => transaction.id === bankTransactionId)
  if (!bank) return 0
  const allocated = data.bankAllocations
    .filter((allocation) => allocation.bankTransactionId === bankTransactionId)
    .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0)
  return Math.max(0, bank.amountMinor - allocated)
}

function remainingOnLine(data: SharedBusinessData, courierSettlementLineId: string): number {
  const line = data.courierSettlementLines.find((item) => item.id === courierSettlementLineId)
  if (!line) return 0
  const allocated = data.bankAllocations
    .filter((allocation) => allocation.courierSettlementLineId === courierSettlementLineId)
    .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0)
  return Math.max(0, line.reportedNetMinor - allocated)
}

function assertAllocationSafe(data: SharedBusinessData, bankTransactionId: string, lineId: string | undefined, allocatedMinor: number): void {
  const bank = data.bankTransactions.find((transaction) => transaction.id === bankTransactionId)
  if (!bank) throw new Error('Bank transaction not found.')
  if (bank.direction !== 'credit') throw new Error('Only bank credits can be allocated to courier settlements.')
  if (!Number.isInteger(allocatedMinor) || allocatedMinor <= 0) throw new Error('Allocation amount must be a positive PKR minor-unit amount.')
  if (remainingOnBank(data, bankTransactionId) < allocatedMinor) throw new Error('Allocation would exceed the bank transaction amount.')
  if (lineId) {
    const line = data.courierSettlementLines.find((item) => item.id === lineId)
    if (!line) throw new Error('Courier settlement line not found.')
    if (line.currency !== bank.currency) throw new Error('Allocation cannot cross currencies without explicit conversion.')
    if (remainingOnLine(data, lineId) < allocatedMinor) throw new Error('Allocation would exceed the courier settlement line amount.')
  }
}

export async function createBankAllocation(bankTransactionId: string, courierSettlementLineId: string, orderId: string | undefined, allocatedMinor: number): Promise<void> {
  await mutate((data) => {
    const line = courierSettlementLineId
      ? data.courierSettlementLines.find((item) => item.id === courierSettlementLineId)
      : undefined
    if (courierSettlementLineId && !line) throw new Error('Courier settlement line not found.')
    assertAllocationSafe(data, bankTransactionId, line?.id, allocatedMinor)

    const allocation: BankAllocation = {
      id: createId('allocation'),
      bankTransactionId,
      courierSettlementLineId: line?.id,
      orderId: orderId || line?.orderId,
      allocatedMinor,
      currency: 'PKR',
      allocationType: 'manual',
      matchStatus: 'manual',
      matchRule: 'manual',
      explanation: 'Manually created allocation.',
    }
    data.bankAllocations.push(allocation)
    data.matchAuditLog.push({
      id: createId('audit'),
      createdAt: now(),
      actor: 'user',
      action: 'manual_match',
      allocationId: allocation.id,
      bankTransactionId,
      courierSettlementLineId: line?.id,
      orderId: allocation.orderId,
      reason: 'Manual allocation created by user.',
      newValue: { bankTransactionId, courierSettlementLineId: line?.id, orderId: allocation.orderId, allocatedMinor },
    })
  })
}

export async function removeBankAllocation(allocationId: string): Promise<void> {
  await mutate((data) => {
    const existing = data.bankAllocations.find((allocation) => allocation.id === allocationId)
    data.bankAllocations = data.bankAllocations.filter((allocation) => allocation.id !== allocationId)
    if (existing) {
      data.matchAuditLog.push({
        id: createId('audit'),
        createdAt: now(),
        actor: 'user',
        action: 'remove',
        allocationId,
        bankTransactionId: existing.bankTransactionId,
        courierSettlementLineId: existing.courierSettlementLineId,
        orderId: existing.orderId,
        previousValue: { ...existing },
        reason: 'Allocation removed by user.',
      })
    }
  })
}

/**
 * Persists deterministic auto-confirmed matches produced by runMatching().
 * Only unique, confident matches are written; ambiguous candidates remain in
 * the review queue. Existing allocations are never modified.
 */
export async function applyAutomaticMatches(config: Partial<MatchingConfig> = {}): Promise<{ applied: number; skipped: number }> {
  let applied = 0
  let skipped = 0
  await mutate((data) => {
    const result: MatchingRunResult = runMatching(data, config)
    for (const match of result.bankMatches) {
      if (match.confidence !== 'auto_confirmed') { skipped += 1; continue }
      if (!match.courierSettlementLineId) continue
      const line = data.courierSettlementLines.find((item) => item.id === match.courierSettlementLineId)
      if (!line) { skipped += 1; continue }
      // Guard: don't duplicate an identical existing (bank, line) allocation.
      const duplicateLineAllocation = data.bankAllocations.some(
        (allocation) => allocation.bankTransactionId === match.bankTransactionId && allocation.courierSettlementLineId === match.courierSettlementLineId,
      )
      if (duplicateLineAllocation) { skipped += 1; continue }
      try {
        assertAllocationSafe(data, match.bankTransactionId, match.courierSettlementLineId, match.allocatedMinor)
      } catch { skipped += 1; continue }
      const allocation: BankAllocation = {
        id: createId('allocation'),
        bankTransactionId: match.bankTransactionId,
        courierSettlementLineId: match.courierSettlementLineId,
        orderId: match.orderId ?? line.orderId,
        allocatedMinor: match.allocatedMinor,
        currency: 'PKR',
        allocationType: 'auto',
        matchRule: match.rule,
        matchStatus: 'auto_confirmed',
        explanation: match.explanation,
      }
      data.bankAllocations.push(allocation)
      data.matchAuditLog.push({
        id: createId('audit'),
        createdAt: now(),
        actor: 'system',
        action: 'auto_match',
        allocationId: allocation.id,
        bankTransactionId: match.bankTransactionId,
        courierSettlementLineId: match.courierSettlementLineId,
        orderId: allocation.orderId,
        rule: match.rule,
        newValue: { ...allocation },
        reason: match.explanation,
      })
      applied += 1
    }
  })
  return { applied, skipped }
}

/** Allows a user to correct an existing allocation's bank/line/amount, recording previous value and reason. */
export async function correctBankAllocation(
  allocationId: string,
  changes: { bankTransactionId?: string; courierSettlementLineId?: string; orderId?: string; allocatedMinor?: number },
  reason: string,
): Promise<void> {
  if (!reason.trim()) throw new Error('A reason is required to correct an allocation.')
  await mutate((data) => {
    const allocation = data.bankAllocations.find((item) => item.id === allocationId)
    if (!allocation) throw new Error('Allocation not found.')
    const previous = { ...allocation }
    const nextBankId = changes.bankTransactionId ?? allocation.bankTransactionId
    const nextLineId = changes.courierSettlementLineId ?? allocation.courierSettlementLineId
    const nextAmount = changes.allocatedMinor ?? allocation.allocatedMinor

    // Temporarily exclude this allocation from remaining calculations so it can be re-validated.
    const withoutThis = data.bankAllocations.filter((item) => item.id !== allocationId)
    const bank = data.bankTransactions.find((transaction) => transaction.id === nextBankId)
    if (!bank) throw new Error('Bank transaction not found.')
    if (bank.direction !== 'credit') throw new Error('Only bank credits can be allocated to courier settlements.')
    if (!Number.isInteger(nextAmount) || nextAmount <= 0) throw new Error('Correction amount must be a positive PKR minor-unit amount.')
    const bankAllocated = withoutThis.filter((item) => item.bankTransactionId === nextBankId).reduce((sum, item) => sum + item.allocatedMinor, 0)
    if (bankAllocated + nextAmount > bank.amountMinor) throw new Error('Correction would exceed the bank transaction amount.')
    if (nextLineId) {
      const line = data.courierSettlementLines.find((item) => item.id === nextLineId)
      if (!line) throw new Error('Courier settlement line not found.')
      if (line.currency !== bank.currency) throw new Error('Allocation cannot cross currencies without explicit conversion.')
      const lineAllocated = withoutThis.filter((item) => item.courierSettlementLineId === nextLineId).reduce((sum, item) => sum + item.allocatedMinor, 0)
      if (lineAllocated + nextAmount > line.reportedNetMinor) throw new Error('Correction would exceed the courier settlement line amount.')
    }

    allocation.bankTransactionId = nextBankId
    allocation.courierSettlementLineId = nextLineId
    allocation.orderId = changes.orderId ?? allocation.orderId
    allocation.allocatedMinor = nextAmount
    allocation.matchStatus = 'corrected'
    allocation.matchRule = 'manual'
    allocation.correctedFrom = {
      bankTransactionId: previous.bankTransactionId,
      courierSettlementLineId: previous.courierSettlementLineId,
      orderId: previous.orderId,
      allocatedMinor: previous.allocatedMinor,
    }
    allocation.correctionReason = reason.trim()
    allocation.correctedAt = now()

    data.matchAuditLog.push({
      id: createId('audit'),
      createdAt: now(),
      actor: 'user',
      action: 'correct',
      allocationId,
      bankTransactionId: nextBankId,
      courierSettlementLineId: nextLineId,
      orderId: allocation.orderId,
      previousValue: { ...previous },
      newValue: { bankTransactionId: nextBankId, courierSettlementLineId: nextLineId, orderId: allocation.orderId, allocatedMinor: nextAmount },
      reason: reason.trim(),
    })
  })
}

// --- Courier partners & rate cards -----------------------------------------

export async function saveCourierPartner(input: { id?: string; name: string; active?: boolean }): Promise<CourierPartner> {
  let saved: CourierPartner
  await mutate((data) => {
    const name = input.name.trim()
    if (!name) throw new Error('Courier partner name is required.')
    const existing = input.id ? data.courierPartners.find((partner) => partner.id === input.id) : undefined
    if (data.courierPartners.some((partner) => partner.id !== existing?.id && partner.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A courier partner with that name already exists.')
    }
    if (existing) {
      existing.name = name
      if (typeof input.active === 'boolean') existing.active = input.active
      existing.updatedAt = now()
      saved = existing
    } else {
      saved = { id: createId('courier-partner'), name, currency: 'PKR', active: input.active ?? true, createdAt: now(), updatedAt: now() }
      data.courierPartners.push(saved)
    }
  })
  return saved!
}

export async function saveCourierRateCard(input: Omit<CourierRateCard, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<CourierRateCard> {
  let saved: CourierRateCard
  await mutate((data) => {
    if (!input.courierName.trim()) throw new Error('Courier name is required on a rate card.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveDate) || !Number.isFinite(Date.parse(`${input.effectiveDate}T00:00:00Z`)) || new Date(`${input.effectiveDate}T00:00:00Z`).toISOString().slice(0, 10) !== input.effectiveDate) throw new Error('Effective date must be a valid YYYY-MM-DD date.')
    const existing = input.id ? data.courierRateCards.find((card) => card.id === input.id) : undefined
    if (existing) {
      throw new Error('Courier rate cards are immutable. Add a new card with its correct effective date to preserve historical calculations.')
    } else {
      saved = { ...input, id: createId('rate-card'), createdAt: now(), updatedAt: now() }
      data.courierRateCards.push(saved)
    }
  })
  return saved!
}

export async function deleteCourierRateCard(id: string): Promise<void> {
  await mutate((data) => {
    const card = data.courierRateCards.find((item) => item.id === id)
    if (card && data.orders.some((order) => (order.dispatchDate ?? order.orderDate) >= card.effectiveDate && (order.courierPartner ?? data.courierSettlementLines.find((line) => line.orderId === order.id)?.courierName ?? '').toLocaleLowerCase() === card.courierName.toLocaleLowerCase())) {
      throw new Error('This rate card is referenced by historical orders and cannot be deleted. Add a new effective-dated card instead.')
    }
    data.courierRateCards = data.courierRateCards.filter((card) => card.id !== id)
  })
}

