import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { calculateCommandCentreSummary, buildCopilotContext, buildWorkspaceFacts } from '../domain/commandCentre'
import { buildCashFlowForecast } from '../domain/cashFlow'
import { calculateReadinessScore } from '../domain/readinessScore'
import { calculateReconciliationSummary } from '../domain/settlement'
import { createDemoBusinessData } from '../data/demoData'
import type { SharedBusinessData } from '../types/data'
import { BUSINESS_DATA_UPDATED_EVENT, replaceAllBusinessData } from '../services/database'

const emptyData = (): SharedBusinessData => ({
  businessProfiles: [],
  customers: [],
  products: [],
  productCostHistory: [],
  stockMovements: [],
  orders: [],
  orderItems: [],
  invoices: [],
  invoiceLines: [],
  paymentRecords: [],
  courierSettlementLines: [],
  settlementBatches: [],
  bankTransactions: [],
  bankAllocations: [],
  expenses: [],
  financialObligations: [],
  exportInvoices: [],
  fxPayouts: [],
  fxPayoutAllocations: [],
  prcRecords: [],
  evidenceDocuments: [],
  importBatches: [],
  reconciliationIssues: [],
  profitabilityPlans: [],
  cashFlowScenarios: [],
  courierPartners: [],
  courierRateCards: [],
  matchAuditLog: [],
  sourceDocuments: [],
  documentBlobs: [],
  suppliers: [],
  supplierBills: [],
  paymentAllocations: [],
  ledgerAdjustments: [],
  recurringObligations: [],
})

describe('Phase 9 Command Centre summaries', () => {
  it('uses the shared domain calculations for settlement, cash flow and readiness', () => {
    const data = createDemoBusinessData()
    const summary = calculateCommandCentreSummary(data)

    expect(summary.settlement).toMatchObject(calculateReconciliationSummary(data))
    expect(summary.settlement?.expectedMinor).toBe(1_475_000)
    expect(summary.settlement?.courierReportedMinor).toBe(1_425_000)
    expect(summary.settlement?.bankReceivedMinor).toBe(1_400_000)
    expect(summary.cashFlow).toEqual(buildCashFlowForecast(data, {
      startDate: data.businessProfiles[0].snapshotDate,
      horizonDays: 30,
    }))
    expect(summary.cashFlow?.closingMinor).toBe(8_025_000)
    expect(summary.readiness).toEqual(calculateReadinessScore(data))
  })

  it('updates order, stock, profitability and FX summaries from changed shared records', () => {
    const data = createDemoBusinessData()
    const before = calculateCommandCentreSummary(data)
    const shirt = data.products.find((product) => product.id === 'product-sh-blk')
    if (!shirt) throw new Error('Demo shirt product is missing.')
    shirt.sellingPriceMinor += 100_00
    data.orders[0].grossTotalMinor += 100_00
    data.products[0].physicalStock = data.products[0].reorderLevel
    data.fxPayouts[0].bankCreditMinor = undefined

    const after = calculateCommandCentreSummary(data)
    expect(after.dispatchedSales.grossMinor).toBe(before.dispatchedSales.grossMinor + 100_00)
    expect(after.stockWarnings.some((product) => product.id === data.products[0].id)).toBe(true)
    expect(after.profitability?.weightedContributionMinor).not.toBe(before.profitability?.weightedContributionMinor)
    expect(after.fxTrace.pendingBankCreditCount).toBe(before.fxTrace.pendingBankCreditCount + 1)
  })

  it('reports absent source records as unavailable rather than fabricating zero summaries', () => {
    const summary = calculateCommandCentreSummary(emptyData())
    expect(summary.settlement).toBeNull()
    expect(summary.cashFlow).toBeNull()
    expect(summary.profitability).toBeNull()
    expect(summary.readiness).toBeNull()
    expect(summary.dispatchedSales).toEqual({ grossMinor: 0, orderCount: 0 })
    expect(summary.fxTrace).toEqual({ invoiceCount: 0, pendingBankCreditCount: 0 })
    expect(buildCopilotContext(summary, 'settlement')).toBeNull()
    expect(buildCopilotContext(summary, 'cashflow')).toBeNull()
    expect(buildCopilotContext(summary, 'profitability')).toBeNull()
    expect(buildCopilotContext(summary, 'readiness')).toBeNull()
  })

  it('sends only allowlisted aggregate fields to the Copilot context', () => {
    const data = createDemoBusinessData()
    data.customers[0].email = 'private@example.test'
    const summary = calculateCommandCentreSummary(data)
    const context = buildCopilotContext(summary, 'settlement')

    expect(context).not.toBeNull()
    expect(JSON.stringify(context)).not.toContain('private@example.test')
    expect(JSON.stringify(context)).not.toContain(data.businessProfiles[0].name)
    expect(Object.keys(context?.summary ?? {}).sort()).toEqual([
      'bankOutstandingMinor',
      'bankReceivedMinor',
      'courierReportedMinor',
      'expectedMinor',
      'openIssueCount',
      'unexpectedCourierDeductionMinor',
    ])
  })

  it('builds topic-specific Copilot contexts from the existing summaries', () => {
    const summary = calculateCommandCentreSummary(createDemoBusinessData())
    const cashflow = buildCopilotContext(summary, 'cashflow')
    const profitability = buildCopilotContext(summary, 'profitability')
    const readiness = buildCopilotContext(summary, 'readiness')

    expect(cashflow?.topic).toBe('cashflow')
    expect(profitability?.topic).toBe('profitability')
    expect(readiness?.topic).toBe('readiness')
    expect(JSON.stringify([cashflow, profitability, readiness])).not.toContain('Ahsan Clothing Store')
  })

  it('builds grounded facts for a courier question and excludes customer contact data', () => {
    const data = createDemoBusinessData()
    data.customers[0].email = 'private@example.test'
    data.customers[0].phone = '0300-0000000'
    const context = buildWorkspaceFacts(data, 'How many courier settlement amounts remain unpaid?')
    const serialized = JSON.stringify(context)
    const facts = Object.fromEntries(context.facts.map((fact) => [fact.label, fact.value]))

    expect(context.mode).toBe('ask')
    expect(context.topic).toBe('settlement')
    expect(facts['Courier settlement lines with an unpaid balance']).toBe('1')
    expect(facts['Bank outstanding (reported but not yet credited)']).toBe('PKR 250.00')
    expect(context.facts.some((fact) => fact.label.includes('O-103'))).toBe(true)
    expect(serialized).not.toContain('private@example.test')
    expect(serialized).not.toContain('0300-0000000')
  })

  it('states honestly when there is no workspace data', () => {
    const context = buildWorkspaceFacts(emptyData(), 'How much money is pending from couriers?')
    const facts = Object.fromEntries(context.facts.map((fact) => [fact.label, fact.value]))
    expect(facts['Business name']).toBe('No business profile recorded')
    expect(facts['Settlement data']).toBe('No orders, courier reports or bank credits are recorded yet.')
  })

  it('includes highest and lowest margin products for a profitability question', () => {
    const context = buildWorkspaceFacts(createDemoBusinessData(), 'Which products have the highest contribution?')
    expect(context.topic).toBe('profitability')
    expect(context.facts.some((fact) => fact.label.startsWith('Highest-margin product:'))).toBe(true)
    expect(context.facts.some((fact) => fact.label.startsWith('Lowest-margin product:'))).toBe(true)
  })
})

describe('Phase 9 shared-data refresh notifications', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { dispatchEvent: vi.fn() })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('announces a committed shared snapshot replacement so mounted summaries can refresh', async () => {
    await replaceAllBusinessData(createDemoBusinessData())
    expect(window.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: BUSINESS_DATA_UPDATED_EVENT }))
  })
})
