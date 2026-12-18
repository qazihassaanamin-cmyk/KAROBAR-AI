import { describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { buildCashFlowForecast, getDefaultScenarioOverrides } from '../domain/cashFlow'

const r = (amount: number) => amount * 100

describe('Phase 5 Cash Flow Radar', () => {
  it('builds a 30-day forecast from the fixed Ahsan Clothing Store data', () => {
    const data = createDemoBusinessData()
    const forecast = buildCashFlowForecast(data)

    expect(forecast.days).toHaveLength(30)
    expect(forecast.openingMinor).toBe(r(100000))
    expect(forecast.incomingMinor).toBe(r(30250))
    expect(forecast.outgoingMinor).toBe(r(50000))
    expect(forecast.closingMinor).toBe(r(80250))
    expect(forecast.days[0].closingMinor).toBe(r(100000))
    expect(forecast.firstNegativeDate).toBeUndefined()
    expect(forecast.events.find((event) => event.sourceId === 'cash-o103-250')?.certainty).toBe('expected')
    expect(forecast.events.find((event) => event.sourceId === 'cash-salary-15000')?.certainty).toBe('expected')

    const stress = buildCashFlowForecast(data, { overrides: getDefaultScenarioOverrides(data) })
    expect(stress.closingMinor).toBe(r(68250))
    expect(stress.events.find((event) => event.sourceId === 'cash-o103-250')?.date).toBe('2027-01-03')
  })

  it('applies date, delay and expected-amount changes without mutating source records', () => {
    const data = createDemoBusinessData()
    const baseline = buildCashFlowForecast(data)
    const overrides = getDefaultScenarioOverrides(data)
    const changed = buildCashFlowForecast(data, { overrides: { ...overrides, expectedDate: '2026-12-24', delayDays: 3, expectedAmountMinor: r(1000) } })

    expect(baseline.events.find((event) => event.sourceId === 'cash-o103-250')?.date).toBe('2026-12-20')
    expect(changed.events.find((event) => event.sourceId === 'cash-o103-250')).toMatchObject({ date: '2026-12-27', amountMinor: r(1000) })
    expect(data.financialObligations.find((obligation) => obligation.id === 'cash-o103-250')?.amountMinor).toBe(r(250))
  })

  it('includes a scenario expense and updates low and negative warnings', () => {
    const data = createDemoBusinessData()
    const overrides = getDefaultScenarioOverrides(data)
    const changed = buildCashFlowForecast(data, { overrides: { ...overrides, expenseDate: '2026-12-22', expenseAmountMinor: r(100000) } })

    expect(changed.events.find((event) => event.sourceId === 'scenario:additional-expense')).toMatchObject({ date: '2026-12-22', amountMinor: r(100000), certainty: 'estimated' })
    expect(changed.closingMinor).toBe(r(-19750))
    expect(changed.firstLowBalanceDate).toBe('2026-12-22')
    expect(changed.firstNegativeDate).toBe('2026-12-25')
  })

  it('excludes received and paid obligations and paid expenses', () => {
    const data = createDemoBusinessData()
    data.financialObligations.push({ id: 'already-paid', name: 'Paid supplier', amountMinor: r(8000), currency: 'PKR', dueDate: '2026-12-20', kind: 'supplier', status: 'paid', certainty: 'actual' })
    data.financialObligations.push({ id: 'paid-expense', name: 'Already paid expense', dueDate: '2026-12-21', kind: 'other_payable', amountMinor: r(5000), currency: 'PKR', status: 'paid', certainty: 'actual' })
    const forecast = buildCashFlowForecast(data)

    expect(forecast.events.some((event) => event.sourceId === 'already-paid' || event.sourceId === 'paid-expense')).toBe(false)
  })

  it('never labels an unpaid future obligation as actual cash', () => {
    const data = createDemoBusinessData()
    data.financialObligations.push({ id: 'unpaid-actual-flag', name: 'Pending receipt', amountMinor: r(1000), currency: 'PKR', dueDate: '2026-12-23', kind: 'other_receivable', status: 'planned', certainty: 'actual' })

    const forecast = buildCashFlowForecast(data)
    expect(forecast.events.find((event) => event.sourceId === 'unpaid-actual-flag')?.certainty).toBe('expected')
  })

  it('does not add historical bank credits or disputed courier deductions as future inflows', () => {
    const data = createDemoBusinessData()
    const forecast = buildCashFlowForecast(data)

    expect(data.bankTransactions.filter((transaction) => transaction.direction === 'credit').reduce((sum, transaction) => sum + transaction.amountMinor, 0)).toBe(r(14000))
    expect(forecast.events.some((event) => event.sourceId === 'bank-b01' || event.sourceId === 'bank-b02')).toBe(false)
    expect(forecast.events.some((event) => event.amountMinor === r(500))).toBe(false)
    expect(forecast.incomingMinor).toBe(r(30250))
  })
})
