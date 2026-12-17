import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import { createBackupFile, parseBackupFile } from '../services/backup'

const r = (amount: number) => amount * 100

describe('Phase 2 shared demo data', () => {
  it('creates the exact Ahsan Clothing Store product and stock seed', () => {
    const data = createDemoBusinessData()

    expect(data.businessProfiles[0].name).toBe('Ahsan Clothing Store')
    expect(data.products.map((product) => [product.sku, product.sellingPriceMinor / 100, product.physicalStock])).toEqual([
      ['SH-BLK', 2500, 98],
      ['TR-BLU', 3500, 57],
      ['JK-BLK', 6000, 20],
    ])
  })

  it('creates the exact three-stage settlement seed without double counting', () => {
    const data = createDemoBusinessData()

    expect(data.orders.reduce((sum, order) => sum + order.expectedNetSettlementMinor, 0)).toBe(r(14750))
    expect(data.courierSettlementLines.reduce((sum, line) => sum + line.reportedNetMinor, 0)).toBe(r(14250))
    expect(data.bankTransactions.reduce((sum, transaction) => sum + transaction.amountMinor, 0)).toBe(r(14000))

    expect(data.reconciliationIssues.find((issue) => issue.type === 'unexpected_courier_deduction')?.amountMinor).toBe(r(500))
    expect(data.reconciliationIssues.find((issue) => issue.type === 'bank_outstanding')?.amountMinor).toBe(r(250))
    expect(r(14750) - r(14000)).toBe(r(750))
  })

  it('persists and reloads the shared records through IndexedDB', async () => {
    const demo = createDemoBusinessData()
    await replaceAllBusinessData(demo)

    const reloaded = await getAllBusinessData()
    expect(reloaded.businessProfiles[0].name).toBe('Ahsan Clothing Store')
    expect(reloaded.products).toHaveLength(3)
    expect(reloaded.orders).toHaveLength(3)
    expect(reloaded.bankTransactions).toHaveLength(2)
  })

  it('creates and parses a usable JSON backup', () => {
    const data = createDemoBusinessData()
    const backup = createBackupFile(data)
    const restored = parseBackupFile(JSON.stringify(backup))

    expect(restored.businessProfiles[0].name).toBe('Ahsan Clothing Store')
    expect(restored.products).toHaveLength(3)
  })

  it('stores the exact base and stress cash-flow snapshots', () => {
    const data = createDemoBusinessData()
    const base = data.cashFlowScenarios.find((scenario) => scenario.kind === 'base')
    const stress = data.cashFlowScenarios.find((scenario) => scenario.kind === 'stress')

    expect(base?.openingCashMinor).toBe(r(100000))
    expect(base?.closingCashMinor).toBe(r(80250))
    expect(stress?.closingCashMinor).toBe(r(68250))
    expect(stress?.changes).toEqual([
      { kind: 'delay_inflow', obligationId: 'cash-o103-250', date: '2027-01-03', amountMinor: r(250) },
      { kind: 'add_expense', date: '2026-12-22', amountMinor: r(12000) },
    ])
  })

  it('stores exact profitability and foreign-currency demo values separately', () => {
    const data = createDemoBusinessData()
    const plan = data.profitabilityPlans[0]
    const invoice = data.exportInvoices[0]
    const payout = data.fxPayouts[0]

    expect(plan.monthlyFixedCostMinor).toBe(r(130000))
    expect(plan.weightedAverageSellingPriceMinor).toBe(r(3500))
    expect(plan.weightedAverageVariableCostMinor).toBe(r(2050))
    expect(plan.weightedAverageContributionMinor).toBe(r(1450))
    expect(plan.breakEvenEquivalentUnits).toBe(90)
    expect(plan.targetProfitEquivalentUnits).toBe(159)

    expect(invoice.invoiceCurrency).toBe('USD')
    expect(invoice.invoiceAmountMinor).toBe(100000)
    expect(invoice.providerFeeMinor).toBe(2500)
    expect(invoice.netPayoutMinor).toBe(97500)
    expect(payout.bankCreditCurrency).toBe('PKR')
    expect(payout.bankCreditMinor).toBe(r(270000))
  })

  it('rejects unsupported, malformed and partially corrupted backups', () => {
    expect(() => parseBackupFile('{not json')).toThrow('not valid JSON')

    const unsupported = JSON.stringify({ format: 'other', version: 99, createdAt: new Date().toISOString(), businessName: 'Test', data: {} })
    expect(() => parseBackupFile(unsupported)).toThrow('not a valid KAROBAR IQ backup')

    const demo = createDemoBusinessData()
    const corrupted = createBackupFile(demo)
    corrupted.data.products = [{ id: 'missing-currency-fields' }] as typeof corrupted.data.products
    corrupted.data.products[0].currency = 'EUR' as 'PKR'
    expect(() => parseBackupFile(JSON.stringify(corrupted))).toThrow()
  })

  it('does not create duplicate records when the demo is loaded repeatedly', async () => {
    const demo = createDemoBusinessData()
    await replaceAllBusinessData(demo)
    await replaceAllBusinessData(demo)

    const reloaded = await getAllBusinessData()
    expect(reloaded.products).toHaveLength(3)
    expect(reloaded.orders).toHaveLength(3)
    expect(reloaded.courierSettlementLines).toHaveLength(3)
    expect(reloaded.bankTransactions).toHaveLength(2)
    expect(reloaded.reconciliationIssues).toHaveLength(2)
  })
})
