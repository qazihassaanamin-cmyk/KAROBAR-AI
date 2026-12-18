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
  const obligations = data.financialObligations
    .filter((record) => record.id !== 'opening-cash')
    .map((record) => obligationEvent(record, startDate))
    .filter((event): event is CashFlowEvent => event !== undefined)
  // Financial obligations are the cash-schedule source. Expense records are
  // used by profitability planning and may describe the same costs, so adding
  // them here would double-count the demo's supplier, salary, utility and rent.
  return obligations
    .sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label))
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
