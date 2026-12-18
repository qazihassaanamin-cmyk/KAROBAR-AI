import { describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { calculateReadinessScore, READINESS_WEIGHTS } from '../domain/readinessScore'

describe('Phase 7 Karobar Score', () => {
  it('uses the five documented original weights', () => {
    expect(Object.values(READINESS_WEIGHTS)).toEqual([25, 25, 20, 15, 15])
    expect(Object.values(READINESS_WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBe(100)
  })

  it('calculates the fictional demo with five explainable categories', () => {
    const result = calculateReadinessScore(createDemoBusinessData())
    expect(result.score).not.toBeNull()
    expect(result.validCategoryCount).toBe(5)
    expect(result.availableWeight).toBe(100)
    expect(result.components.map((item) => item.appliedWeightPercent)).toEqual([25, 25, 20, 15, 15])
    expect(result.components.find((item) => item.id === 'settlement')?.score).toBeCloseTo(14000 / 14750 * 100)
    expect(result.components.find((item) => item.id === 'cashReserve')?.score).toBeCloseTo(100000 / 130000 / 3 * 100)
    expect(result.components.find((item) => item.id === 'profitability')?.score).toBeCloseTo((1_000 / 2_500 + 1_500 / 3_500 + 2_500 / 6_000) / 3 / 0.5 * 100)
    expect(result.components.find((item) => item.id === 'receivables')?.score).toBe(100)
    expect(result.components.find((item) => item.id === 'recordCompleteness')?.score).toBe(100)
    expect(result.components.every((item) => item.explanation.length > 0 && item.improvement.length > 0 && item.evidence.length > 0)).toBe(true)
    expect(result.score).toBe(Math.round(result.components.reduce((sum, item) => sum + (item.score ?? 0) * item.weight, 0) / result.availableWeight))
  })

  it('excludes unavailable profitability and renormalizes the remaining weights', () => {
    const data = createDemoBusinessData()
    data.products = []
    const result = calculateReadinessScore(data)
    expect(result.validCategoryCount).toBe(4)
    expect(result.availableWeight).toBe(80)
    expect(result.score).not.toBeNull()
    expect(result.components.find((item) => item.id === 'profitability')).toMatchObject({ score: null, appliedWeightPercent: null, status: 'unavailable' })
    expect(result.components.find((item) => item.id === 'settlement')?.appliedWeightPercent).toBeCloseTo(25 / 80 * 100)
    expect(result.components.find((item) => item.id === 'cashReserve')?.appliedWeightPercent).toBeCloseTo(25 / 80 * 100)
    expect(result.components.filter((item) => item.score !== null).reduce((sum, item) => sum + (item.appliedWeightPercent ?? 0), 0)).toBeCloseTo(100)
    expect(result.components.find((item) => item.id === 'profitability')?.explanation).toContain('Unavailable')
  })

  it('does not publish an index when fewer than three categories are valid', () => {
    const data = createDemoBusinessData()
    data.orders = []
    data.courierSettlementLines = []
    data.bankTransactions = []
    data.bankAllocations = []
    data.financialObligations = []
    data.paymentRecords = []
    data.profitabilityPlans = []
    data.expenses = []
    data.invoices = []
    const result = calculateReadinessScore(data)
    expect(result.validCategoryCount).toBe(2)
    expect(result.score).toBeNull()
    expect(result.components.every((item) => item.appliedWeightPercent === null)).toBe(true)
  })

  it('publishes the weighted index when exactly three categories are valid', () => {
    const data = createDemoBusinessData()
    data.financialObligations = []
    data.expenses = []
    data.profitabilityPlans = []
    const result = calculateReadinessScore(data)
    expect(result.validCategoryCount).toBe(3)
    expect(result.score).not.toBeNull()
    expect(result.components.filter((item) => item.score !== null).reduce((sum, item) => sum + (item.appliedWeightPercent ?? 0), 0)).toBeCloseTo(100)
  })

  it('accepts a zero score as valid measured data, not as missing data', () => {
    const data = createDemoBusinessData()
    data.orders = data.orders.map((order) => ({ ...order, expectedNetSettlementMinor: 100_000_000 }))
    data.bankAllocations = []
    const result = calculateReadinessScore(data)
    const settlement = result.components.find((item) => item.id === 'settlement')
    expect(settlement?.score).toBe(0)
    expect(settlement?.status).toBe('needs_attention')
    expect(settlement?.appliedWeightPercent).toBe(25)
  })

  it('scores an explicitly recorded zero cash balance as valid zero', () => {
    const data = createDemoBusinessData()
    data.financialObligations = data.financialObligations.map((item) => item.id === 'opening-cash' ? { ...item, amountMinor: 0 } : item)
    const result = calculateReadinessScore(data)
    const cash = result.components.find((item) => item.id === 'cashReserve')
    expect(cash?.score).toBe(0)
    expect(cash?.status).toBe('needs_attention')
    expect(cash?.appliedWeightPercent).toBe(25)
  })

  it('does not count unrelated or over-allocated bank credits toward settlements', () => {
    const data = createDemoBusinessData()
    const baseline = calculateReadinessScore(data).components.find((item) => item.id === 'settlement')?.score
    data.bankTransactions.push({ id: 'bank-unrelated', bankReference: 'UNRELATED', postedAt: '2026-12-17', amountMinor: 100_000_000, currency: 'PKR', direction: 'credit', provenance: 'manual' })
    data.bankAllocations.push(
      { id: 'allocation-over', bankTransactionId: 'bank-b01', orderId: 'O-101', allocatedMinor: 50_000_000, currency: 'PKR', allocationType: 'manual' },
      { id: 'allocation-unrelated', bankTransactionId: 'bank-unrelated', orderId: 'O-NOT-RECORDED', allocatedMinor: 100_000_000, currency: 'PKR', allocationType: 'manual' },
    )
    expect(calculateReadinessScore(data).components.find((item) => item.id === 'settlement')?.score).toBe(baseline)
  })

  it('requires both receivable records and a positive amount to score health', () => {
    const data = createDemoBusinessData()
    data.invoices = []
    data.financialObligations = data.financialObligations.map((item) => item.kind === 'other_receivable' && item.id !== 'opening-cash' ? { ...item, amountMinor: 0 } : item)
    const result = calculateReadinessScore(data)
    expect(result.components.find((item) => item.id === 'receivables')).toMatchObject({ score: null, status: 'unavailable' })
  })

  it('scores overdue invoices on their unpaid balance and excludes paid records', () => {
    const data = createDemoBusinessData()
    data.invoices = [
      { id: 'invoice-overdue', orderId: 'O-101', invoiceNumber: 'I-1', issueDate: '2026-12-01', dueDate: '2026-12-10', status: 'partly_paid', currency: 'PKR', discountMinor: 0, shippingMinor: 0, manualTaxMinor: 0, totalMinor: 10_000, paidMinor: 4_000, provenance: 'manual' },
      { id: 'invoice-paid', invoiceNumber: 'I-2', issueDate: '2026-12-01', dueDate: '2026-12-10', status: 'paid', currency: 'PKR', discountMinor: 0, shippingMinor: 0, manualTaxMinor: 0, totalMinor: 20_000, paidMinor: 20_000, provenance: 'manual' },
    ]
    data.financialObligations = data.financialObligations.filter((item) => item.id === 'opening-cash')
    const receivables = calculateReadinessScore(data).components.find((item) => item.id === 'receivables')
    expect(receivables?.score).toBe(0)
    expect(receivables?.explanation).toContain('60')
    expect(receivables?.improvement).toContain('overdue')
  })

  it('explains unavailable categories in a completely empty business snapshot', () => {
    const data = createDemoBusinessData()
    data.businessProfiles = []
    data.products = []
    data.orders = []
    data.orderItems = []
    data.courierSettlementLines = []
    data.bankTransactions = []
    data.bankAllocations = []
    data.financialObligations = []
    data.expenses = []
    data.profitabilityPlans = []
    data.invoices = []
    const result = calculateReadinessScore(data)
    expect(result.score).toBeNull()
    expect(result.validCategoryCount).toBe(0)
    expect(result.components.every((item) => item.status === 'unavailable' && item.score === null && item.appliedWeightPercent === null)).toBe(true)
    expect(result.components.every((item) => item.explanation.startsWith('Unavailable:') && item.improvement.length > 0)).toBe(true)
  })
})
