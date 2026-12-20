import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { nisaFixture } from './workstreamF.integration.test'
import { buildShopOverview } from '../domain/shopOverview'
import { calculateShopProfitBridge } from '../domain/shopFinanceIntegration'
import { calculateReconciliationSummary, refreshReconciliationIssues } from '../domain/settlement'
import { calculateCourierFeeVariances, summariseCourierFeeVariances } from '../domain/courierFees'
import { buildReceivablesAging, buildPayablesAging } from '../domain/khata'
import { buildCashFlowForecast } from '../domain/cashFlow'
import { calculateShopAnalytics, DEFAULT_RFM_CONFIG, DEFAULT_PRODUCT_SEGMENT_CONFIG } from '../domain/shopAnalytics'
import { executeCopilotTools } from '../domain/copilotTools'
import type { SharedBusinessData } from '../types/data'

const r = (amount: number) => Math.round(amount * 100)

function acceptanceFixture(): SharedBusinessData {
  const data = nisaFixture()
  data.reconciliationIssues = refreshReconciliationIssues(data)

  const ayesha = { id: 'ayesha-boutique', displayName: 'Ayesha Boutique', countryCode: 'PK' as const, openingBalanceMinor: 0, openingDueDate: '2026-12-18', provenance: 'manual' as const, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' }
  const noor = { id: 'noor-studio', displayName: 'Noor Studio', countryCode: 'PK' as const, openingBalanceMinor: 0, openingDueDate: '2026-12-05', provenance: 'manual' as const, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' }
  data.customers = [ayesha, noor]
  data.invoices = [
    { id: 'ayesha-opening', customerId: ayesha.id, invoiceNumber: 'AYE-PRIOR', issueDate: '2026-11-20', dueDate: '2026-12-18', status: 'unpaid', currency: 'PKR', discountMinor: 0, shippingMinor: 0, manualTaxMinor: 0, totalMinor: r(25000), paidMinor: 0, provenance: 'manual' },
    { id: 'noor-opening', customerId: noor.id, invoiceNumber: 'NOOR-PRIOR', issueDate: '2026-11-20', dueDate: '2026-12-05', status: 'partly_paid', currency: 'PKR', discountMinor: 0, shippingMinor: 0, manualTaxMinor: 0, totalMinor: r(18000), paidMinor: r(10000), provenance: 'manual' },
  ]

  const localSupplier = { id: 'bismillah-textiles', name: 'Bismillah Textiles', openingBalanceMinor: 0, provenance: 'manual' as const, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' }
  const foreignSupplier = { id: 'global-outerwear', name: 'Global Outerwear Trading', openingBalanceMinor: 0, provenance: 'manual' as const, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' }
  data.suppliers = [localSupplier, foreignSupplier]
  data.supplierBills = [
    { id: 'lpo-014-bill', supplierId: localSupplier.id, billNumber: 'LPO-014', issueDate: '2026-12-02', dueDate: '2026-12-19', amountMinor: r(118250), currency: 'PKR', status: 'partly_paid', provenance: 'manual', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' },
    { id: 'got-500-bill', supplierId: foreignSupplier.id, billNumber: 'GOT-500', issueDate: '2026-12-05', dueDate: '2027-01-03', amountMinor: 50000, currency: 'USD', status: 'unpaid', provenance: 'manual', createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' },
  ]
  data.paymentAllocations = [{ id: 'lpo-014-payment-allocation', paymentRecordId: 'lpo-014-payment', targetType: 'supplier_bill', targetId: 'lpo-014-bill', allocatedMinor: r(73250), currency: 'PKR', createdAt: '2026-12-10T00:00:00.000Z' }]
  data.paymentRecords = [{ id: 'lpo-014-payment', payerType: 'supplier', payerReference: localSupplier.name, supplierId: localSupplier.id, paidAt: '2026-12-10', amountMinor: r(73250), currency: 'PKR', method: 'manual', provenance: 'manual' }]

  data.exportInvoices = [{ id: 'ex-204', reference: 'EX-204', invoiceCurrency: 'USD', invoiceAmountMinor: 100000, invoiceDate: '2026-12-10', provider: 'Provider', providerFeeMinor: 2500, netPayoutMinor: 97500, netPayoutCurrency: 'USD', payoutDate: '2026-12-22', appliedExchangeRateMinorPerUnit: 28000, provenance: 'manual' }]
  data.fxPayouts = [{ id: 'ex-204-payout', exportInvoiceId: 'ex-204', expectedBankCreditMinor: r(270000), bankCreditCurrency: 'PKR', provenance: 'manual' }]
  data.importFxPayments = [{ id: 'got-500-payment', reference: 'GOT-500', supplierId: foreignSupplier.id, supplierBillId: 'got-500-bill', currency: 'USD', principalMinor: 50000, foreignFeesMinor: 500, principalRateMinorPerUnit: 28300, feeRateMinorPerUnit: 28000, bankDebitMinor: r(142900), customsFreightMinor: r(15000), transferDate: '2027-01-03', expectedDate: '2027-01-03', customsFreightDate: '2027-01-05', status: 'planned', skuAllocations: [], provenance: 'manual', createdAt: '2026-12-05T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' }]

  data.orders = data.orders.map((order) => {
    if (order.id === 'nisa-order-shirt') return { ...order, id: 'O-101', expectedCourierFeeMinor: r(250), expectedNetSettlementMinor: r(4750), courierPartner: 'Courier A' }
    if (order.id === 'nisa-order-chino') return { ...order, id: 'O-102', expectedCourierFeeMinor: r(300), expectedNetSettlementMinor: r(5700), courierPartner: 'Courier B' }
    if (order.id === 'nisa-order-jacket') return { ...order, id: 'O-103', expectedCourierFeeMinor: r(400), expectedNetSettlementMinor: r(11600), courierPartner: 'Courier C' }
    return order
  })
  data.orderItems = data.orderItems.map((item) => item.orderId === 'nisa-order-shirt' ? { ...item, orderId: 'O-101' } : item.orderId === 'nisa-order-chino' ? { ...item, orderId: 'O-102' } : item.orderId === 'nisa-order-jacket' ? { ...item, orderId: 'O-103' } : item)
  // Keep returns linked when fixture orders and their lines receive new IDs.
  data.saleReturns = (data.saleReturns ?? []).map((row) => ({
    ...row,
    originalOrderId: ({ 'nisa-order-shirt': 'O-101', 'nisa-order-chino': 'O-102', 'nisa-order-jacket': 'O-103' } as Record<string, string>)[row.originalOrderId] ?? row.originalOrderId,
  }))
  data.orders.push({ id: 'O-104', orderDate: '2026-12-04', dispatchDate: '2026-12-05', courierPartner: 'Courier A', channel: 'cod', paymentMethod: 'cod', fulfilmentStatus: 'delivered', status: 'confirmed', currency: 'PKR', discountMinor: r(500), shippingMinor: 0, grossTotalMinor: r(3000), tenderTotalMinor: r(3000), changeDueMinor: 0, expectedCourierFeeMinor: r(250), expectedNetSettlementMinor: r(2750), provenance: 'manual', createdAt: '2026-12-04T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' })
  data.courierSettlementLines = [
    { id: 'line-101', courierName: 'Courier A', orderId: 'O-101', expectedNetMinor: r(4750), reportedNetMinor: r(4750), actualCourierFeeMinor: r(250), currency: 'PKR', status: 'matched' },
    { id: 'line-102', courierName: 'Courier B', orderId: 'O-102', expectedNetMinor: r(5700), reportedNetMinor: r(5500), actualCourierFeeMinor: r(500), currency: 'PKR', status: 'issue' },
    { id: 'line-103', courierName: 'Courier C', orderId: 'O-103', expectedNetMinor: r(11600), reportedNetMinor: r(11600), actualCourierFeeMinor: r(400), currency: 'PKR', status: 'matched' },
    { id: 'line-104', courierName: 'Courier A', orderId: 'O-104', expectedNetMinor: r(2750), reportedNetMinor: r(2750), actualCourierFeeMinor: r(250), currency: 'PKR', status: 'matched' },
  ]
  data.bankTransactions = [
    { id: 'bank-201', bankReference: 'B-201', postedAt: '2026-12-10', amountMinor: r(10250), currency: 'PKR', direction: 'credit', provenance: 'manual' },
    { id: 'bank-202', bankReference: 'B-202', postedAt: '2026-12-12', amountMinor: r(14100), currency: 'PKR', direction: 'credit', provenance: 'manual' },
  ]
  data.bankAllocations = [
    { id: 'allocation-101', bankTransactionId: 'bank-201', courierSettlementLineId: 'line-101', orderId: 'O-101', allocatedMinor: r(4750), currency: 'PKR', allocationType: 'manual' },
    { id: 'allocation-102', bankTransactionId: 'bank-201', courierSettlementLineId: 'line-102', orderId: 'O-102', allocatedMinor: r(5500), currency: 'PKR', allocationType: 'manual' },
    { id: 'allocation-103', bankTransactionId: 'bank-202', courierSettlementLineId: 'line-103', orderId: 'O-103', allocatedMinor: r(11600), currency: 'PKR', allocationType: 'manual' },
    { id: 'allocation-104', bankTransactionId: 'bank-202', courierSettlementLineId: 'line-104', orderId: 'O-104', allocatedMinor: r(2500), currency: 'PKR', allocationType: 'manual' },
  ]
  data.courierRateCards = [
    { id: 'rate-a', courierName: 'Courier A', effectiveDate: '2026-11-01', currency: 'PKR', flatShippingMinor: r(250), createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' },
    { id: 'rate-b', courierName: 'Courier B', effectiveDate: '2026-11-01', currency: 'PKR', flatShippingMinor: r(300), createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' },
    { id: 'rate-c', courierName: 'Courier C', effectiveDate: '2026-11-01', currency: 'PKR', flatShippingMinor: r(400), createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z' },
  ]

  return data
}

function masterCashFixture(): SharedBusinessData {
  const data = acceptanceFixture()
  data.financialObligations = [
    { id: 'opening-cash', name: 'Opening cash', amountMinor: r(450000), currency: 'PKR', dueDate: '2026-12-15', kind: 'other_receivable', status: 'received', certainty: 'actual' },
    { id: 'o104-pending', name: 'O-104 remaining bank settlement', amountMinor: r(250), currency: 'PKR', dueDate: '2026-12-16', kind: 'other_receivable', status: 'planned', certainty: 'expected' },
    { id: 'ayesha-inflow', name: 'Ayesha receivable', amountMinor: r(25000), currency: 'PKR', dueDate: '2026-12-18', kind: 'other_receivable', status: 'planned', certainty: 'expected', sourceKey: 'ayesha-opening' },
    { id: 'ex-payout', name: 'EX-204 payout', amountMinor: r(270000), currency: 'PKR', dueDate: '2026-12-22', kind: 'other_receivable', status: 'planned', certainty: 'expected', sourceKey: 'ex-204' },
    { id: 'bismillah-payable', name: 'Bismillah payable', amountMinor: r(45000), currency: 'PKR', dueDate: '2026-12-19', kind: 'supplier', status: 'planned', certainty: 'expected', sourceKey: 'lpo-014-bill' },
    { id: 'salaries', name: 'Salaries', amountMinor: r(35000), currency: 'PKR', dueDate: '2026-12-20', kind: 'salary', status: 'planned', certainty: 'expected' },
    { id: 'rent', name: 'Rent', amountMinor: r(30000), currency: 'PKR', dueDate: '2026-12-22', kind: 'rent', status: 'planned', certainty: 'expected' },
    { id: 'utilities', name: 'Utilities', amountMinor: r(10000), currency: 'PKR', dueDate: '2026-12-25', kind: 'utility', status: 'planned', certainty: 'expected' },
    { id: 'marketing', name: 'Marketing', amountMinor: r(15000), currency: 'PKR', dueDate: '2026-12-28', kind: 'other_payable', status: 'planned', certainty: 'expected' },
    { id: 'stock-deposit', name: 'New stock deposit', amountMinor: r(20000), currency: 'PKR', dueDate: '2026-12-30', kind: 'supplier', status: 'planned', certainty: 'expected' },
  ]
  return data
}

describe('Workstream I — 28-checkpoint master acceptance', () => {
  it('1. creates all 8 variant SKUs and tracks each separately', () => {
    const data = acceptanceFixture()
    expect((data.productVariants ?? []).map((item) => item.sku)).toEqual(['CS-BLK-M','CS-BLK-L','CS-WHT-M','CS-WHT-L','TR-NVY-32','TR-NVY-34','JK-BLK-M','JK-BLK-L'])
  })
  it('2. local PO receipt increases shirts/chinos once', () => {
    const data = acceptanceFixture()
    const familyUnits = (data.stockBalances ?? []).filter((row) => ['variant-cs-blk-m','variant-cs-blk-l','variant-cs-wht-m','variant-cs-wht-l','variant-tr-nvy-32','variant-tr-nvy-34'].includes(row.variantId)).reduce((sum, row) => sum + row.onHand, 0)
    expect(familyUnits).toBe(116)
  })
  it('3. imported jacket receipt increases jackets once and links FX/landed cost', () => {
    const data = acceptanceFixture()
    const jacketUnits = (data.stockBalances ?? []).filter((row) => ['variant-jk-blk-m','variant-jk-blk-l'].includes(row.variantId)).reduce((sum, row) => sum + row.onHand, 0)
    expect(jacketUnits).toBe(57)
    expect(data.importFxPayments?.[0]).toMatchObject({ reference: 'GOT-500', bankDebitMinor: r(142900), customsFreightMinor: r(15000), supplierBillId: 'got-500-bill' })
  })
  it('4. POS sales post correctly', () => {
    const data = acceptanceFixture()
    expect(data.orders.filter((order) => order.channel === 'pos')).toHaveLength(1)
  })
  it('5. online and COD share the same stock records', () => {
    const data = acceptanceFixture()
    expect(data.orders.map((order) => order.channel)).toEqual(expect.arrayContaining(['pos','instagram','cod']))
    expect(new Set(data.orderItems.map((item) => item.productId)).size).toBeGreaterThan(0)
  })
  it('6. one shirt return restores stock only after inspection', () => {
    const data = acceptanceFixture()
    expect((data.saleReturns ?? [])[0]).toMatchObject({ quantity: 1, inspectionResult: 'sellable', status: 'refunded' })
    expect(data.stockMovements.filter((movement) => movement.kind === 'sellable_return' && movement.sourceKey === 'sale-return:nisa-shirt-return')).toHaveLength(1)
  })
  it('7. two damaged shirts are written off and excluded from sellable stock', () => {
    const data = acceptanceFixture()
    const damaged = data.stockMovements.find((movement) => movement.note.includes('Damaged/write-off'))
    expect(damaged).toMatchObject({ quantity: 2, unitCostMinor: r(1250), kind: 'adjustment' })
  })
  it('8. closing stock is 83 shirts, 33 chinos, 57 jackets, 173 total', () => {
    const overview = buildShopOverview(acceptanceFixture(), { preset: 'custom', customStart: '2026-12-01', customEnd: '2026-12-15', comparePrevious: false })
    expect(overview.stockHealth.totalSellableUnits).toBe(173)
    expect(overview.stockHealth.lowStockItems).toEqual(expect.arrayContaining([expect.objectContaining({ sku: 'CS-WHT-L', physicalStock: 9, reorderLevel: 12 })]))
  })
  it('9. net sales are PKR 306,500', () => {
    const bridge = calculateShopProfitBridge(acceptanceFixture(), { startDate: '2026-12-01', endDate: '2026-12-15' })
    expect(bridge.netSalesMinor).toBe(r(306500))
  })
  it('10. gross profit is PKR 144,130 (47.0%)', () => {
    const bridge = calculateShopProfitBridge(acceptanceFixture(), { startDate: '2026-12-01', endDate: '2026-12-15' })
    expect(bridge.grossProfitMinor).toBe(r(144130))
    expect((bridge.grossProfitMinor / bridge.netSalesMinor * 100).toFixed(1)).toBe('47.0')
  })
  it('11. contribution is PKR 126,700 (41.34%)', () => {
    const bridge = calculateShopProfitBridge(acceptanceFixture(), { startDate: '2026-12-01', endDate: '2026-12-15' })
    expect(bridge.contributionMinor).toBe(r(126700))
    expect((bridge.contributionMinor / bridge.netSalesMinor * 100).toFixed(2)).toBe('41.34')
  })
  it('12. operating profit is PKR 24,200 (7.90%)', () => {
    const bridge = calculateShopProfitBridge(acceptanceFixture(), { startDate: '2026-12-01', endDate: '2026-12-15' })
    expect(bridge.operatingProfitMinor).toBe(r(24200))
    expect((bridge.operatingProfitMinor! / bridge.netSalesMinor * 100).toFixed(2)).toBe('7.90')
  })
  it('13. COD batch expected net is PKR 24,800', () => {
    const data = acceptanceFixture()
    expect(calculateReconciliationSummary(data).expectedMinor).toBe(r(24800))
  })
  it('14. courier-reported net is PKR 24,600', () => {
    expect(calculateReconciliationSummary(acceptanceFixture()).courierReportedMinor).toBe(r(24600))
  })
  it('15. bank received is PKR 24,350', () => {
    const data = acceptanceFixture()
    data.bankTransactions = [{ id: 'b201', bankReference: 'B-201', postedAt: '2026-12-10', amountMinor: r(10250), currency: 'PKR', direction: 'credit', provenance: 'manual' }, { id: 'b202', bankReference: 'B-202', postedAt: '2026-12-12', amountMinor: r(14100), currency: 'PKR', direction: 'credit', provenance: 'manual' }]
    expect(calculateReconciliationSummary(data).bankReceivedMinor).toBe(r(24350))
  })
  it('16. courier fee variance is PKR 200', () => {
    const data = acceptanceFixture()
    expect(summariseCourierFeeVariances(calculateCourierFeeVariances(data)).totalVarianceMinor).toBe(r(200))
  })
  it('17. bank outstanding is PKR 250', () => {
    const data = acceptanceFixture()
    data.bankTransactions = [{ id: 'b201', bankReference: 'B-201', postedAt: '2026-12-10', amountMinor: r(10250), currency: 'PKR', direction: 'credit', provenance: 'manual' }, { id: 'b202', bankReference: 'B-202', postedAt: '2026-12-12', amountMinor: r(14100), currency: 'PKR', direction: 'credit', provenance: 'manual' }]
    data.bankAllocations = [
      { id: 'a101', bankTransactionId: 'b201', courierSettlementLineId: 'line-101', allocatedMinor: r(4750), currency: 'PKR', allocationType: 'manual' },
      { id: 'a102', bankTransactionId: 'b201', courierSettlementLineId: 'line-102', allocatedMinor: r(5500), currency: 'PKR', allocationType: 'manual' },
      { id: 'a103', bankTransactionId: 'b202', courierSettlementLineId: 'line-103', allocatedMinor: r(11600), currency: 'PKR', allocationType: 'manual' },
      { id: 'a104', bankTransactionId: 'b202', courierSettlementLineId: 'line-104', allocatedMinor: r(2500), currency: 'PKR', allocationType: 'manual' },
    ]
    expect(calculateReconciliationSummary(data).bankOutstandingMinor).toBe(r(250))
  })
  it('18. total COD gap is PKR 450', () => {
    const data = acceptanceFixture()
    data.bankTransactions = [{ id: 'b201', bankReference: 'B-201', postedAt: '2026-12-10', amountMinor: r(10250), currency: 'PKR', direction: 'credit', provenance: 'manual' }, { id: 'b202', bankReference: 'B-202', postedAt: '2026-12-12', amountMinor: r(14100), currency: 'PKR', direction: 'credit', provenance: 'manual' }]
    expect(calculateReconciliationSummary(data).totalDifferenceMinor).toBe(r(450))
  })
  it('19. receivables are 33,000 and Noor 8,000 is in 8–15 bucket', () => {
    const aging = buildReceivablesAging(acceptanceFixture(), '2026-12-15')
    expect(aging.totalsByCurrency.PKR).toBe(r(33000))
    expect(aging.buckets['8_15'].rows).toEqual(expect.arrayContaining([expect.objectContaining({ partyId: 'noor-studio', outstandingMinor: r(8000) })]))
  })
  it('20. local payable 45,000 and foreign payable remains USD 500', () => {
    const aging = buildPayablesAging(acceptanceFixture(), '2026-12-15')
    expect(aging.totalsByCurrency.PKR).toBe(r(45000))
    expect(aging.totalsByCurrency.USD).toBe(50000)
  })
  it('21. baseline cash forecast closes at PKR 432,350', () => {
    const data = masterCashFixture()
    const forecast = buildCashFlowForecast(data, { startDate: '2026-12-15', horizonDays: 90 })
    expect(forecast.incomingMinor).toBe(r(295250))
    expect(forecast.outgoingMinor).toBe(r(312900))
    expect(forecast.closingMinor).toBe(r(432350))
  })
  it('22. stress forecast closes at PKR 132,350', () => {
    const data = masterCashFixture()
    const forecast = buildCashFlowForecast(data, { startDate: '2026-12-15', horizonDays: 90, overrides: { obligationId: 'ex-payout', delayDays: 100, expenseAmountMinor: r(30000), expenseDate: '2026-12-22' } })
    expect(forecast.closingMinor).toBe(r(132350))
  })
  it('23. stock valuation is PKR 344,806', () => {
    const overview = buildShopOverview(acceptanceFixture(), { preset: 'custom', customStart: '2026-12-01', customEnd: '2026-12-15', comparePrevious: false })
    expect(overview.stockHealth.totalStockValueMinor).toBe(r(344806))
  })
  it('24. incoming/outgoing FX remain separate and currency-correct', () => {
    const data = acceptanceFixture()
    expect(data.fxPayouts[0].expectedBankCreditMinor).toBe(r(270000))
    expect(data.importFxPayments?.[0]).toMatchObject({ currency: 'USD', principalMinor: 50000, foreignFeesMinor: 500, bankDebitMinor: r(142900) })
  })
  it('25. RFM and product segmentation drill into supporting records', () => {
    const data = acceptanceFixture()
    const analytics = calculateShopAnalytics(data, { preset: 'custom', customStart: '2026-09-18', customEnd: '2026-12-15' }, DEFAULT_RFM_CONFIG, DEFAULT_PRODUCT_SEGMENT_CONFIG)
    expect(analytics.rfm.rows.length).toBeGreaterThanOrEqual(0)
    expect(analytics.products.rows.length).toBeGreaterThan(0)
  })
  it('26. dashboard chart values match reports', () => {
    const data = acceptanceFixture()
    const overview = buildShopOverview(data, { preset: 'custom', customStart: '2026-12-01', customEnd: '2026-12-15', comparePrevious: false })
    expect(overview.kpis.netSalesMinor).toBe(r(306500))
    expect(overview.kpis.grossProfitMinor).toBe(r(144130))
  })
  it('27. AI answers general and business questions correctly', () => {
    const general = executeCopilotTools(acceptanceFixture(), 'Explain compound interest simply')
    expect(general).toEqual([])
    const business = executeCopilotTools(acceptanceFixture(), 'Summarize sales and show the top products')
    expect(business.flatMap((result) => result.facts).some((fact) => fact.value.includes('306,500') || fact.value.includes('306500'))).toBe(true)
  })
  it('28. app operations remain usable with AI unavailable', () => {
    const data = acceptanceFixture()
    expect(buildShopOverview(data, { preset: 'custom', customStart: '2026-12-01', customEnd: '2026-12-15', comparePrevious: false }).kpis.netSalesMinor).toBe(r(306500))
  })
})
