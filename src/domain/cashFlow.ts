import { calculateFxBreakdown } from './fxtrace'
import { advanceRecurringDate } from './recurring'
import type { FinancialObligation, SharedBusinessData } from '../types/data'

export type ForecastCertainty = 'actual' | 'expected' | 'estimated'
export type CashEventKind = 'incoming' | 'outgoing'

export interface CashFlowEvent {
  id: string
  label: string
  date: string
  amountMinor: number
  kind: CashEventKind
  certainty: ForecastCertainty
  sourceId: string
}

export interface CashFlowDay {
  date: string
  incomingMinor: number
  outgoingMinor: number
  closingMinor: number
  events: CashFlowEvent[]
}

export interface CashFlowForecast {
  openingMinor: number
  incomingMinor: number
  outgoingMinor: number
  closingMinor: number
  lowBalanceThresholdMinor: number
  firstLowBalanceDate?: string
  firstNegativeDate?: string
  runway: CashFlowRunway
  days: CashFlowDay[]
  events: CashFlowEvent[]
}

export interface CashFlowScenarioOverrides {
  obligationId?: string
  expectedDate?: string
  delayDays: number
  expectedAmountMinor?: number
  expenseAmountMinor: number
  expenseDate: string
  /** Optional scenario: shift a supplier obligation's date (date is the new date, or use supplierDelayDays). */
  supplierObligationId?: string
  supplierDate?: string
  supplierDelayDays?: number
}

export interface CashFlowRunway {
  /** Lowest projected closing balance and the date it occurs. */
  lowestBalanceMinor: number
  lowestBalanceDate: string
  /** Number of days from the start date until projected cash first drops below zero (or null if it never does). */
  daysUntilNegative: number | null
  /** Days the business can cover typical outgoing (avg daily outflow) from opening cash. */
  runwayDays: number | null
}

const DAY_MS = 24 * 60 * 60 * 1000
export const DEFAULT_LOW_BALANCE_THRESHOLD_MINOR = 2_500_000

function dateAtOffset(date: string, offset: number): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + offset * DAY_MS).toISOString().slice(0, 10)
}

function shiftDate(date: string, days: number): string {
  return dateAtOffset(date, days)
}

function obligationEvent(obligation: FinancialObligation, startDate: string): CashFlowEvent | undefined {
  if (obligation.status === 'received' || obligation.status === 'paid' || obligation.amountMinor <= 0) return undefined
  const incoming = obligation.kind === 'other_receivable'
  const certainty: ForecastCertainty = obligation.certainty === 'estimated' || obligation.certainty === 'projection'
    ? 'estimated'
    : 'expected'
  const date = obligation.dueDate < startDate ? startDate : obligation.dueDate
  return {
    id: `obligation:${obligation.id}`,
    label: obligation.name,
    date,
    amountMinor: obligation.amountMinor,
    kind: incoming ? 'incoming' : 'outgoing',
    certainty,
    sourceId: obligation.id,
  }
}

function buildEvents(data: SharedBusinessData, startDate: string): CashFlowEvent[] {
  const endDate = dateAtOffset(startDate, 89)
  const actualLinkedKeys = new Set<string>()
  const bankById = new Map(data.bankTransactions.map((bank) => [bank.id, bank]))
  for (const allocation of data.bankAllocations) {
    const bank = bankById.get(allocation.bankTransactionId)
    if (!bank || bank.direction !== 'credit' || bank.currency !== 'PKR') continue
    const line = allocation.courierSettlementLineId
      ? data.courierSettlementLines.find((item) => item.id === allocation.courierSettlementLineId)
      : undefined
    if (line) actualLinkedKeys.add(line.id)
  }
  for (const tender of data.orderTenders ?? []) {
    if (tender.reference && data.bankTransactions.some((bank) => bank.direction === 'credit' && bank.currency === 'PKR' && bank.bankReference.toLocaleLowerCase() === tender.reference?.toLocaleLowerCase())) {
      actualLinkedKeys.add(tender.id)
    }
  }
  for (const payout of data.fxPayouts) {
    if (typeof payout.bankCreditMinor !== 'number') continue
    actualLinkedKeys.add(payout.id)
    actualLinkedKeys.add(payout.exportInvoiceId)
  }
  for (const payment of data.importFxPayments ?? []) {
    if (payment.status !== 'paid') continue
    actualLinkedKeys.add(payment.id)
    if (payment.supplierBillId) actualLinkedKeys.add(payment.supplierBillId)
    if (payment.purchaseOrderId) actualLinkedKeys.add(payment.purchaseOrderId)
  }
  const obligations = data.financialObligations
    .filter((record) => record.id !== 'opening-cash' && !(record.sourceKey && actualLinkedKeys.has(record.sourceKey)))
    .map((record) => obligationEvent(record, startDate))
    .filter((event): event is CashFlowEvent => event !== undefined)
  const derived: CashFlowEvent[] = []
  const linked = (...keys: Array<string | undefined>) => data.financialObligations.some((item) => Boolean(item.sourceKey && keys.includes(item.sourceKey) && !['paid', 'received', 'skipped'].includes(item.status)))
  const futureBanks = data.bankTransactions.filter((bank) => bank.direction === 'credit' && bank.currency === 'PKR' && bank.postedAt > startDate)
  for (const bank of futureBanks) derived.push({ id: `bank:${bank.id}`, label: `Bank credit · ${bank.bankReference}`, date: bank.postedAt, amountMinor: bank.amountMinor, kind: 'incoming', certainty: 'actual', sourceId: bank.id })

  for (const tender of data.orderTenders ?? []) {
    if (!tender.expectedSettlementDate || !['card', 'bank_transfer', 'mobile_wallet'].includes(tender.method) || tender.expectedSettlementDate < startDate || tender.expectedSettlementDate > endDate) continue
    const order = data.orders.find((item) => item.id === tender.orderId)
    if (!order || linked(order.id, `order:${order.id}:tender:${tender.id}`)) continue
    const allocated = data.bankAllocations.filter((item) => item.orderId === order.id).reduce((sum, item) => sum + item.allocatedMinor, 0)
    const matchingBankReference = data.bankTransactions.some((bank) => bank.direction === 'credit' && bank.currency === 'PKR' && bank.bankReference.toLocaleLowerCase() === tender.reference?.toLocaleLowerCase())
    const remaining = matchingBankReference ? 0 : Math.max(0, tender.amountMinor - allocated)
    if (remaining > 0) derived.push({ id: `tender:${tender.id}`, label: `Card/wallet settlement · ${order.id}`, date: tender.expectedSettlementDate, amountMinor: remaining, kind: 'incoming', certainty: 'expected', sourceId: tender.id })
  }

  for (const line of data.courierSettlementLines) {
    if (!line.orderId || !line.settlementDate || linked(line.id, line.orderId)) continue
    const allocated = data.bankAllocations.filter((item) => {
      const bank = bankById.get(item.bankTransactionId)
      const matchesLine = item.courierSettlementLineId ? item.courierSettlementLineId === line.id : item.orderId === line.orderId
      return matchesLine && bank?.direction === 'credit' && bank.currency === 'PKR'
    }).reduce((sum, item) => sum + item.allocatedMinor, 0)
    const outstanding = Math.max(0, line.reportedNetMinor - allocated)
    if (outstanding > 0) derived.push({ id: `courier:${line.id}`, label: `Courier payout · ${line.orderId}`, date: line.settlementDate < startDate ? startDate : line.settlementDate, amountMinor: outstanding, kind: 'incoming', certainty: 'expected', sourceId: line.id })
  }

  for (const invoice of data.invoices) {
    if (invoice.currency !== 'PKR' || ['draft', 'cancelled', 'paid'].includes(invoice.status)) continue
    const date = invoice.dueDate ?? invoice.issueDate
    if (date < startDate || date > endDate || linked(invoice.id, invoice.orderId)) continue
    const allocated = data.paymentAllocations.filter((item) => item.targetType === 'invoice' && item.targetId === invoice.id).reduce((sum, item) => sum + item.allocatedMinor, 0)
    const remaining = Math.max(0, invoice.totalMinor - invoice.paidMinor - allocated)
    if (remaining > 0) derived.push({ id: `invoice:${invoice.id}`, label: `Customer receivable · ${invoice.invoiceNumber}`, date, amountMinor: remaining, kind: 'incoming', certainty: 'expected', sourceId: invoice.id })
  }
  for (const bill of data.supplierBills) {
    if (bill.currency !== 'PKR' || ['paid', 'cancelled'].includes(bill.status)) continue
    const date = bill.dueDate ?? bill.issueDate
    if (date < startDate || date > endDate || linked(bill.id, bill.purchaseOrderId, bill.goodsReceiptId) || (data.importFxPayments ?? []).some((payment) => payment.status === 'planned' && payment.supplierBillId === bill.id)) continue
    const paid = data.paymentAllocations.filter((item) => item.targetType === 'supplier_bill' && item.targetId === bill.id).reduce((sum, item) => sum + item.allocatedMinor, 0)
    const remaining = Math.max(0, bill.amountMinor - paid)
    if (remaining > 0) derived.push({ id: `bill:${bill.id}`, label: `Supplier bill · ${bill.billNumber}`, date, amountMinor: remaining, kind: 'outgoing', certainty: 'expected', sourceId: bill.id })
  }

  for (const recurring of data.recurringObligations) {
    if (recurring.status !== 'active' || recurring.currency !== 'PKR') continue
    let date = recurring.nextDueDate
    for (let guard = 0; date <= endDate && guard < 100; guard += 1) {
      const key = `${recurring.id}:${date}`
      const exists = data.financialObligations.some((item) => item.occurrenceKey === key || (item.recurringSourceId === recurring.id && item.dueDate === date))
      if (date >= startDate && (!recurring.endDate || date <= recurring.endDate) && !exists) derived.push({ id: `recurring:${key}`, label: recurring.name, date, amountMinor: recurring.amountMinor, kind: 'outgoing', certainty: 'expected', sourceId: recurring.id })
      const following = advanceRecurringDate(date, recurring)
      if (following <= date) break
      date = following
    }
  }

  for (const invoice of data.exportInvoices) {
    const date = invoice.payoutDate ?? invoice.paymentDate
    if (!date || date < startDate || date > endDate) continue
    const payout = data.fxPayouts.find((item) => item.exportInvoiceId === invoice.id)
    if (typeof payout?.bankCreditMinor === 'number') {
      if (payout.receivedAt && payout.receivedAt > startDate) derived.push({ id: `fx-bank:${payout.id}`, label: `Export bank credit · ${invoice.reference}`, date: payout.receivedAt, amountMinor: payout.bankCreditMinor, kind: 'incoming', certainty: 'actual', sourceId: payout.id })
      continue
    }
    if (linked(invoice.id)) continue
    if (typeof invoice.appliedExchangeRateMinorPerUnit === 'number') {
      const expected = payout?.expectedBankCreditMinor
      if (typeof expected === 'number' && expected > 0) derived.push({ id: `fx-expected:${invoice.id}`, label: `Expected export payout · ${invoice.reference}`, date, amountMinor: expected, kind: 'incoming', certainty: 'expected', sourceId: invoice.id })
      else {
        const result = calculateFxBreakdown({ invoiceCurrency: invoice.invoiceCurrency, invoiceAmountMinor: invoice.invoiceAmountMinor, providerFeeMinor: invoice.providerFeeMinor, platformFeeMinor: invoice.platformFeeMinor, transferFeeMinor: invoice.transferFeeMinor, conversionFeeMinor: invoice.conversionFeeMinor, otherFeeMinor: invoice.otherFeeMinor, appliedExchangeRateMinorPerUnit: invoice.appliedExchangeRateMinorPerUnit })
        if (result.valid && result.calculation.pkrAtAppliedRateMinor) derived.push({ id: `fx-expected:${invoice.id}`, label: `Expected export payout · ${invoice.reference}`, date, amountMinor: result.calculation.pkrAtAppliedRateMinor, kind: 'incoming', certainty: 'expected', sourceId: invoice.id })
      }
    } else if (payout?.expectedBankCreditMinor && payout.expectedBankCreditMinor > 0) {
      derived.push({ id: `fx-expected:${invoice.id}`, label: `Expected export payout · ${invoice.reference}`, date, amountMinor: payout.expectedBankCreditMinor, kind: 'incoming', certainty: 'expected', sourceId: invoice.id })
    }
  }
  for (const payment of data.importFxPayments ?? []) {
    if (payment.status === 'planned' && payment.bankDebitMinor && payment.expectedDate && payment.expectedDate >= startDate && payment.expectedDate <= endDate && !linked(payment.id, payment.supplierBillId, payment.purchaseOrderId)) derived.push({ id: `import-fx:${payment.id}`, label: `Foreign supplier remittance · ${payment.reference}`, date: payment.expectedDate, amountMinor: payment.bankDebitMinor, kind: 'outgoing', certainty: 'expected', sourceId: payment.id })
    if (payment.status === 'paid' && payment.bankDebitMinor && payment.paidAt && payment.paidAt > startDate && payment.paidAt <= endDate) derived.push({ id: `import-fx-paid:${payment.id}`, label: `Paid foreign supplier remittance · ${payment.reference}`, date: payment.paidAt, amountMinor: payment.bankDebitMinor, kind: 'outgoing', certainty: 'actual', sourceId: payment.id })
    const freightDate = payment.customsFreightDate ?? payment.expectedDate
    if (payment.customsFreightMinor > 0 && freightDate && freightDate >= startDate && freightDate <= endDate) derived.push({ id: `import-fx-freight:${payment.id}`, label: `Customs / freight · ${payment.reference}`, date: freightDate, amountMinor: payment.customsFreightMinor, kind: 'outgoing', certainty: 'expected', sourceId: payment.id })
  }

  // Expenses are not added separately because the same payable may already be scheduled.
  return obligations.concat(derived).sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label))
}

function applyScenario(events: CashFlowEvent[], overrides?: CashFlowScenarioOverrides): CashFlowEvent[] {
  if (!overrides) return events
  const selected = overrides.obligationId ? `obligation:${overrides.obligationId}` : undefined
  const supplierSelected = overrides.supplierObligationId ? `obligation:${overrides.supplierObligationId}` : undefined
  const changed = events.map((event) => {
    if (event.id === selected) {
      const date = overrides.expectedDate || event.date
      return {
        ...event,
        date: shiftDate(date, Math.max(0, overrides.delayDays)),
        amountMinor: overrides.expectedAmountMinor ?? event.amountMinor,
      }
    }
    if (event.id === supplierSelected) {
      const baseDate = overrides.supplierDate || event.date
      return { ...event, date: shiftDate(baseDate, Math.max(0, overrides.supplierDelayDays ?? 0)) }
    }
    return event
  })
  if (overrides.expenseAmountMinor > 0) {
    changed.push({
      id: 'scenario:additional-expense',
      label: 'Scenario-only expense',
      date: overrides.expenseDate,
      amountMinor: overrides.expenseAmountMinor,
      kind: 'outgoing',
      certainty: 'estimated',
      sourceId: 'scenario:additional-expense',
    })
  }
  return changed
}

export function buildCashFlowForecast(
  data: SharedBusinessData,
  options: { startDate?: string; horizonDays?: number; overrides?: CashFlowScenarioOverrides; lowBalanceThresholdMinor?: number } = {},
): CashFlowForecast {
  const startDate = options.startDate ?? data.businessProfiles[0]?.snapshotDate ?? new Date().toISOString().slice(0, 10)
  const horizonDays = Math.max(1, Math.min(90, Math.floor(options.horizonDays ?? 30)))
  const opening = data.financialObligations.find((obligation) => obligation.id === 'opening-cash' && obligation.status === 'received')
  const openingMinor = opening?.amountMinor ?? data.paymentRecords
    .filter((payment) => payment.currency === 'PKR' && payment.paidAt < startDate)
    .reduce((sum, payment) => sum + payment.amountMinor, 0)
  const baseEvents = buildEvents(data, startDate)
  const events = applyScenario(baseEvents, options.overrides)
    .filter((event) => event.date >= startDate && event.date <= dateAtOffset(startDate, horizonDays - 1))
    .sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label))
  const days: CashFlowDay[] = []
  let closingMinor = openingMinor

  for (let offset = 0; offset < horizonDays; offset += 1) {
    const date = dateAtOffset(startDate, offset)
    const dayEvents = events.filter((event) => event.date === date)
    const incomingMinor = dayEvents.filter((event) => event.kind === 'incoming').reduce((sum, event) => sum + event.amountMinor, 0)
    const outgoingMinor = dayEvents.filter((event) => event.kind === 'outgoing').reduce((sum, event) => sum + event.amountMinor, 0)
    closingMinor += incomingMinor - outgoingMinor
    days.push({ date, incomingMinor, outgoingMinor, closingMinor, events: dayEvents })
  }

  const threshold = options.lowBalanceThresholdMinor ?? data.businessProfiles[0]?.minCashBufferMinor ?? DEFAULT_LOW_BALANCE_THRESHOLD_MINOR
  const lowestDay = days.reduce((lowest, day) => (day.closingMinor < lowest.closingMinor ? day : lowest), days[0] ?? { date: startDate, closingMinor: openingMinor } as CashFlowDay)
  const negativeIndex = days.findIndex((day) => day.closingMinor < 0)
  const totalOutgoing = events.filter((event) => event.kind === 'outgoing').reduce((sum, event) => sum + event.amountMinor, 0)
  const averageDailyOutgoing = totalOutgoing / horizonDays
  const runwayDays = averageDailyOutgoing > 0 ? Math.max(0, Math.floor(openingMinor / averageDailyOutgoing)) : null
  return {
    openingMinor,
    incomingMinor: events.filter((event) => event.kind === 'incoming').reduce((sum, event) => sum + event.amountMinor, 0),
    outgoingMinor: totalOutgoing,
    closingMinor,
    lowBalanceThresholdMinor: threshold,
    firstLowBalanceDate: days.find((day) => day.closingMinor <= threshold)?.date,
    firstNegativeDate: days.find((day) => day.closingMinor < 0)?.date,
    runway: {
      lowestBalanceMinor: lowestDay.closingMinor,
      lowestBalanceDate: lowestDay.date,
      daysUntilNegative: negativeIndex >= 0 ? negativeIndex : null,
      runwayDays,
    },
    days,
    events,
  }
}

export function getDefaultScenarioOverrides(data: SharedBusinessData): CashFlowScenarioOverrides {
  const savedStress = data.cashFlowScenarios.find((scenario) => scenario.kind === 'stress')
  const delayed = savedStress?.changes.find((change) => change.kind === 'delay_inflow')
  const additionalExpense = savedStress?.changes.find((change) => change.kind === 'add_expense')
  const target = delayed?.obligationId
    ? data.financialObligations.find((obligation) => obligation.id === delayed.obligationId)
    : data.financialObligations.find((obligation) => obligation.kind === 'other_receivable' && obligation.status !== 'received')
  return {
    obligationId: target?.id,
    expectedDate: target?.dueDate,
    delayDays: delayed && target ? Math.max(0, Math.round((Date.parse(`${delayed.date}T00:00:00Z`) - Date.parse(`${target.dueDate}T00:00:00Z`)) / DAY_MS)) : 0,
    expectedAmountMinor: target?.amountMinor,
    expenseAmountMinor: additionalExpense?.amountMinor ?? 0,
    expenseDate: additionalExpense?.date ?? data.businessProfiles[0]?.snapshotDate ?? new Date().toISOString().slice(0, 10),
    supplierObligationId: data.financialObligations.find((obligation) => obligation.kind === 'supplier' && obligation.status !== 'paid' && obligation.status !== 'received')?.id,
    supplierDate: undefined,
    supplierDelayDays: 0,
  }
}

export function createScenarioOverrides(
  base: CashFlowScenarioOverrides,
  updates: Partial<CashFlowScenarioOverrides>,
): CashFlowScenarioOverrides {
  return { ...base, ...updates }
}

export function getUpcomingEvents(forecast: CashFlowForecast, kind: CashEventKind, limit = 6): CashFlowEvent[] {
  return forecast.events.filter((event) => event.kind === kind).slice(0, limit)
}
