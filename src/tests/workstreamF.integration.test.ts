import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { buildCashFlowForecast } from '../domain/cashFlow'
import { calculateReadinessScore } from '../domain/readinessScore'
import { calculateShopProfitBridge, KAROBAR_SCORE_METHOD_VERSION } from '../domain/shopFinanceIntegration'
import { buildShopOverview } from '../domain/shopOverview'
import { executeCopilotTools } from '../domain/copilotTools'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import { saveImportFxPayment } from '../services/importFxRepository'
import type { SharedBusinessData } from '../types/data'

const r = (amount: number) => Math.round(amount * 100)
const timestamp = '2026-12-15T12:00:00.000Z'

export function nisaFixture(): SharedBusinessData {
  const data = createDemoBusinessData()
  data.businessProfiles = [{ ...data.businessProfiles[0], id: 'nisa-fixture', name: 'Nisa Apparel & Lifestyle', snapshotDate: '2026-12-15' }]
  const products = [
    { id: 'shirt', sku: 'CS-BLK-M', name: 'Classic Cotton Shirt', price: 2500, cost: 1250, pack: 80, qty: 56, discount: 3000, refund: 2500, category: 'Apparel' },
    { id: 'chino', sku: 'TR-NVY-32', name: 'Everyday Chino', price: 3500, cost: 1850, pack: 90, qty: 25, discount: 2500, refund: 0, category: 'Apparel' },
    { id: 'jacket', sku: 'JK-BLK-M', name: 'Winter Jacket', price: 6000, cost: 3158, pack: 120, qty: 15, discount: 3000, refund: 0, category: 'Outerwear' },
  ]
  data.productVariants = [
    { id: 'variant-cs-blk-m', productId: 'shirt', displayName: 'Black / Medium', attributes: { color: 'Black', size: 'M' }, sku: 'CS-BLK-M', currency: 'PKR', sellingPriceMinor: r(2500), purchaseCostMinor: r(1250), packagingCostMinor: r(80), deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 12, physicalStock: 31, reservedStock: 0, active: true, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'variant-cs-blk-l', productId: 'shirt', displayName: 'Black / Large', attributes: { color: 'Black', size: 'L' }, sku: 'CS-BLK-L', currency: 'PKR', sellingPriceMinor: r(2500), purchaseCostMinor: r(1250), packagingCostMinor: r(80), deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 12, physicalStock: 21, reservedStock: 0, active: true, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'variant-cs-wht-m', productId: 'shirt', displayName: 'White / Medium', attributes: { color: 'White', size: 'M' }, sku: 'CS-WHT-M', currency: 'PKR', sellingPriceMinor: r(2500), purchaseCostMinor: r(1250), packagingCostMinor: r(80), deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 12, physicalStock: 22, reservedStock: 0, active: true, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'variant-cs-wht-l', productId: 'shirt', displayName: 'White / Large', attributes: { color: 'White', size: 'L' }, sku: 'CS-WHT-L', currency: 'PKR', sellingPriceMinor: r(2500), purchaseCostMinor: r(1250), packagingCostMinor: r(80), deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 12, physicalStock: 9, reservedStock: 0, active: true, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'variant-tr-nvy-32', productId: 'chino', displayName: 'Navy / 32', attributes: { color: 'Navy', size: '32' }, sku: 'TR-NVY-32', currency: 'PKR', sellingPriceMinor: r(3500), purchaseCostMinor: r(1850), packagingCostMinor: r(90), deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 10, physicalStock: 16, reservedStock: 0, active: true, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'variant-tr-nvy-34', productId: 'chino', displayName: 'Navy / 34', attributes: { color: 'Navy', size: '34' }, sku: 'TR-NVY-34', currency: 'PKR', sellingPriceMinor: r(3500), purchaseCostMinor: r(1850), packagingCostMinor: r(90), deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 10, physicalStock: 17, reservedStock: 0, active: true, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'variant-jk-blk-m', productId: 'jacket', displayName: 'Black / Medium', attributes: { color: 'Black', size: 'M' }, sku: 'JK-BLK-M', currency: 'PKR', sellingPriceMinor: r(6000), purchaseCostMinor: r(3158), packagingCostMinor: r(120), deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 8, physicalStock: 31, reservedStock: 0, active: true, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
    { id: 'variant-jk-blk-l', productId: 'jacket', displayName: 'Black / Large', attributes: { color: 'Black', size: 'L' }, sku: 'JK-BLK-L', currency: 'PKR', sellingPriceMinor: r(6000), purchaseCostMinor: r(3158), packagingCostMinor: r(120), deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 8, physicalStock: 26, reservedStock: 0, active: true, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp },
  ]
  data.products = products.map((item) => ({ id: item.id, sku: item.sku, name: item.name, currency: 'PKR', sellingPriceMinor: r(item.price), purchaseCostMinor: r(item.cost), packagingCostMinor: r(item.pack), deliveryCostMinor: 0, otherVariableCostMinor: 0, totalVariableCostMinor: r(item.cost + item.pack), openingStock: 0, physicalStock: 0, reservedStock: 0, reorderLevel: 0, active: true, category: item.category, provenance: 'manual', updatedAt: timestamp }))
  data.products = data.products.map((product) => ({ ...product, physicalStock: (data.productVariants ?? []).filter((variant) => variant.productId === product.id).reduce((sum, variant) => sum + variant.physicalStock, 0), reservedStock: 0, reorderLevel: 0 }))
  data.stockBalances = data.productVariants.map((variant) => ({ id: `balance-${variant.id}`, variantId: variant.id, productId: variant.productId, locationId: 'location', onHand: variant.physicalStock, reserved: 0, incoming: 0, inTransit: 0, damagedQuarantined: 0, returnedAwaitingInspection: 0, updatedAt: timestamp }))
  data.orders = products.map((item, index) => ({ id: `nisa-order-${item.id}`, channel: (['pos', 'instagram', 'cod'] as const)[index], orderDate: '2026-12-10', status: 'confirmed', paymentMethod: index === 0 ? 'cash' : 'mixed', fulfilmentStatus: 'dispatched', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: r(item.price * item.qty - item.discount), tenderTotalMinor: 0, changeDueMinor: 0, expectedCourierFeeMinor: 0, expectedNetSettlementMinor: 0, provenance: 'manual', createdAt: timestamp, updatedAt: timestamp }))
  data.orderItems = products.map((item) => ({ id: `nisa-line-${item.id}`, orderId: `nisa-order-${item.id}`, productId: item.id, sku: item.sku, quantity: item.qty, unitPriceMinor: r(item.price), discountMinor: r(item.discount), lineTotalMinor: r(item.price * item.qty - item.discount) }))
  data.stockMovements = products.map((item) => ({ id: `nisa-dispatch-${item.id}`, productId: item.id, quantity: item.qty, unitCostMinor: r(item.cost), kind: 'dispatch', sourceKey: `order:nisa-order-${item.id}:item:nisa-line-${item.id}:dispatch`, occurredAt: timestamp, note: 'Nisa test fixture dispatch', provenance: 'manual' }))
  data.saleReturns = [{ id: 'nisa-shirt-return', originalOrderId: 'nisa-order-shirt', originalOrderItemId: 'nisa-line-shirt', variantId: 'variant-cs-blk-l', locationId: 'location', quantity: 1, reason: 'Acceptance return', status: 'refunded', inspectionResult: 'sellable', refundAmountMinor: r(2500), refundMethod: 'cash', createdAt: timestamp }]
  data.courierSettlementLines = [{ id: 'nisa-courier', courierName: 'Nisa courier', orderId: 'nisa-order-jacket', expectedNetMinor: r(24800), reportedNetMinor: r(24600), actualCourierFeeMinor: r(1400), currency: 'PKR', settlementDate: '2026-12-15', status: 'reported' }]
  data.expenses = [
    { id: 'nisa-pack-courier', date: '2026-12-15', category: 'courier_fee', description: 'Other channel courier cost', amountMinor: r(5300), currency: 'PKR', status: 'paid', provenance: 'manual' },
    { id: 'nisa-payment-fee', date: '2026-12-15', category: 'payment_fee', description: 'Processing fees', amountMinor: r(1850), currency: 'PKR', status: 'paid', provenance: 'manual' },
    { id: 'nisa-return-handling', date: '2026-12-15', category: 'return_handling', description: 'Return handling', amountMinor: r(350), currency: 'PKR', status: 'paid', provenance: 'manual' },
    ...([['rent', 30000], ['salaries', 45000], ['utilities', 10000], ['advertising', 15000]] as const).map(([category, amount]) => ({ id: `nisa-${category}`, date: '2026-12-15', category, description: category, amountMinor: r(amount), currency: 'PKR' as const, status: 'paid' as const, provenance: 'manual' as const })),
  ]
  data.financialObligations = [{ id: 'opening-cash', name: 'Opening cash', amountMinor: r(450000), currency: 'PKR', dueDate: '2026-12-15', kind: 'other_receivable', status: 'received', certainty: 'actual' }]
  data.supplierBills = []
  data.paymentAllocations = []
  data.recurringObligations = []
  data.exportInvoices = []
  data.fxPayouts = []
  data.importFxPayments = []
  data.bankTransactions = []
  data.bankAllocations = []
  data.invoices = []
  data.orderTenders = []
  data.stockMovements = [
    ...data.stockMovements,
    { id: 'nisa-sellable-return', productId: 'shirt', variantId: 'variant-cs-blk-l', quantity: 1, unitCostMinor: r(1250), kind: 'sellable_return', sourceKey: 'sale-return:nisa-shirt-return', occurredAt: timestamp, note: 'Sellable shirt return restored to stock', provenance: 'manual' },
    { id: 'nisa-damaged-writeoff', productId: 'shirt', variantId: 'variant-cs-blk-m', quantity: 2, unitCostMinor: r(1250), kind: 'adjustment', sourceKey: 'nisa-damaged', occurredAt: timestamp, note: 'Damaged/write-off acceptance amount', provenance: 'manual' },
  ]
  return data
}

describe('Workstream F shop-finance integration', () => {
  it('reconciles the extensive Nisa actual profit bridge without modifying demo data', () => {
    const data = nisaFixture()
    const bridge = calculateShopProfitBridge(data, { startDate: '2026-12-01', endDate: '2026-12-15' })
    expect(bridge).toMatchObject({
      grossSalesMinor: r(317500), discountsMinor: r(8500), returnsMinor: r(2500), netSalesMinor: r(306500),
      cogsMinor: r(162370), grossProfitMinor: r(144130), packagingMinor: r(8530),
      courierPaymentFeesMinor: r(8550), returnHandlingMinor: r(350), contributionMinor: r(126700),
      fixedCostsMinor: r(100000), damagedWriteOffMinor: r(2500), operatingProfitMinor: r(24200),
    })
    expect(bridge.actualCostCoveragePercent).toBe(100)
    expect(data.businessProfiles[0].name).toBe('Nisa Apparel & Lifestyle')
    expect(bridge.byParentProduct.find((row) => row.id === 'shirt')?.netSalesMinor).toBe(r(134500))
  })

  it('Checkpoint 13: excludes damage write-offs from sales COGS and deducts them separately from operating profit', () => {
    const bridge = calculateShopProfitBridge(nisaFixture(), { startDate: '2026-12-01', endDate: '2026-12-15' })

    expect(bridge.cogsMinor).toBe(r(162370))
    expect(bridge.damagedWriteOffMinor).toBe(r(2500))
    expect(bridge.operatingProfitMinor).toBe(bridge.contributionMinor - bridge.fixedCostsMinor - bridge.damagedWriteOffMinor)
    expect(bridge.operatingProfitMinor).not.toBe(bridge.contributionMinor - bridge.fixedCostsMinor)
  })

  it('replaces an expected courier event with the matched actual future bank credit', () => {
    const data = createDemoBusinessData()
    data.businessProfiles[0].snapshotDate = '2026-12-15'
    data.orders[0].id = 'O-FUTURE'
    data.courierSettlementLines = [{ id: 'courier-future', courierName: 'Courier', orderId: 'O-FUTURE', expectedNetMinor: r(1000), reportedNetMinor: r(1000), currency: 'PKR', settlementDate: '2026-12-18', status: 'reported' }]
    data.orders = [{ ...data.orders[0], expectedNetSettlementMinor: r(1000) }]
    data.bankTransactions = [{ id: 'bank-future', bankReference: 'BANK-FUTURE', postedAt: '2026-12-18', amountMinor: r(1000), currency: 'PKR', direction: 'credit', provenance: 'manual' }]
    data.bankAllocations = [{ id: 'alloc-future', bankTransactionId: 'bank-future', courierSettlementLineId: 'courier-future', orderId: 'O-FUTURE', allocatedMinor: r(1000), currency: 'PKR', allocationType: 'manual' }]
    data.financialObligations.push({ id: 'courier-obligation', name: 'Courier expected payout', amountMinor: r(1000), currency: 'PKR', dueDate: '2026-12-18', kind: 'other_receivable', status: 'planned', certainty: 'expected', sourceKey: 'courier-future' })
    const forecast = buildCashFlowForecast(data, { startDate: '2026-12-15', horizonDays: 30 })
    expect(forecast.events.filter((event) => event.date === '2026-12-18' && event.kind === 'incoming')).toHaveLength(1)
    expect(forecast.events.find((event) => event.sourceId === 'bank-future')).toMatchObject({ certainty: 'actual', amountMinor: r(1000) })
  })

  it('matches the Nisa cash baseline and FX-delay stress scenario', () => {
    const data = nisaFixture()
    const exportId = 'nisa-export'
    const remittanceId = 'nisa-remittance'
    data.courierSettlementLines = [{ id: 'nisa-pending-courier', courierName: 'Courier', orderId: 'nisa-order-jacket', expectedNetMinor: r(250), reportedNetMinor: r(250), currency: 'PKR', settlementDate: '2026-12-16', status: 'reported' }]
    data.exportInvoices = [{ id: exportId, reference: 'EX-204', invoiceCurrency: 'USD', invoiceAmountMinor: 97500, invoiceDate: '2026-12-10', provider: 'Provider', providerFeeMinor: 0, netPayoutMinor: 97500, netPayoutCurrency: 'USD', payoutDate: '2026-12-22', provenance: 'manual' }]
    data.fxPayouts = [{ id: 'nisa-fx-payout', exportInvoiceId: exportId, expectedBankCreditMinor: r(270000), bankCreditCurrency: 'PKR', provenance: 'manual' }]
    data.importFxPayments = [{ id: remittanceId, reference: 'GOT-500', currency: 'USD', principalMinor: 50000, foreignFeesMinor: 500, bankDebitMinor: r(142900), customsFreightMinor: r(15000), transferDate: '2027-01-03', expectedDate: '2027-01-03', customsFreightDate: '2027-01-05', status: 'planned', skuAllocations: [], provenance: 'manual', createdAt: timestamp, updatedAt: timestamp }]
    data.financialObligations.push(
      { id: 'nisa-opening-receivable', name: 'Ayesha Boutique receivable', amountMinor: r(25000), currency: 'PKR', dueDate: '2026-12-18', kind: 'other_receivable', status: 'planned', certainty: 'expected' },
      { id: 'nisa-export-obligation', name: 'EX-204 payout', amountMinor: r(270000), currency: 'PKR', dueDate: '2026-12-22', kind: 'other_receivable', status: 'planned', certainty: 'expected', sourceKey: exportId },
      { id: 'nisa-supplier-payable', name: 'Bismillah Textiles payable', amountMinor: r(45000), currency: 'PKR', dueDate: '2026-12-19', kind: 'supplier', status: 'planned', certainty: 'expected' },
      { id: 'nisa-salaries', name: 'Salaries', amountMinor: r(35000), currency: 'PKR', dueDate: '2026-12-20', kind: 'salary', status: 'planned', certainty: 'expected' },
      { id: 'nisa-rent', name: 'Rent', amountMinor: r(30000), currency: 'PKR', dueDate: '2026-12-22', kind: 'rent', status: 'planned', certainty: 'expected' },
      { id: 'nisa-utilities', name: 'Utilities and internet', amountMinor: r(10000), currency: 'PKR', dueDate: '2026-12-25', kind: 'utility', status: 'planned', certainty: 'expected' },
      { id: 'nisa-marketing', name: 'Marketing', amountMinor: r(15000), currency: 'PKR', dueDate: '2026-12-28', kind: 'other_payable', status: 'planned', certainty: 'expected' },
      { id: 'nisa-stock-deposit', name: 'New stock deposit', amountMinor: r(20000), currency: 'PKR', dueDate: '2026-12-30', kind: 'supplier', status: 'planned', certainty: 'expected' },
      { id: 'nisa-remittance-obligation', name: 'GOT-500 remittance', amountMinor: r(142900), currency: 'PKR', dueDate: '2027-01-03', kind: 'supplier', status: 'planned', certainty: 'expected', sourceKey: remittanceId },
    )
    const baseline = buildCashFlowForecast(data, { startDate: '2026-12-15', horizonDays: 90, lowBalanceThresholdMinor: r(200000) })
    const stress = buildCashFlowForecast(data, {
      startDate: '2026-12-15', horizonDays: 90, lowBalanceThresholdMinor: r(200000),
      overrides: { obligationId: 'nisa-export-obligation', delayDays: 100, expenseAmountMinor: r(30000), expenseDate: '2026-12-22' },
    })
    expect(baseline.closingMinor).toBe(r(432350))
    expect(stress.closingMinor).toBe(r(132350))
    expect(stress.firstLowBalanceDate).toBe('2027-01-03')
  })

  it('uses the POS tender expected settlement date and replaces an expected export payout with actual credit', () => {
    const data = createDemoBusinessData()
    data.businessProfiles[0].snapshotDate = '2026-12-15'
    data.orders[0] = { ...data.orders[0], id: 'POS-FUTURE' }
    data.orderTenders = [{ id: 'pos-card', orderId: 'POS-FUTURE', method: 'card', amountMinor: r(10000), reference: 'SLIP-1', expectedSettlementDate: '2026-12-18', createdAt: timestamp }]
    data.exportInvoices = [{ id: 'export-future', reference: 'EX-FUTURE', invoiceCurrency: 'USD', invoiceAmountMinor: 100000, invoiceDate: '2026-12-15', provider: 'Provider', providerFeeMinor: 2500, netPayoutMinor: 97500, netPayoutCurrency: 'USD', payoutDate: '2026-12-19', provenance: 'manual' }]
    data.fxPayouts = [{ id: 'payout-future', exportInvoiceId: 'export-future', expectedBankCreditMinor: r(270000), bankCreditCurrency: 'PKR', provenance: 'manual' }]
    data.financialObligations.push({ id: 'fx-obligation-future', name: 'Expected export payout', amountMinor: r(270000), currency: 'PKR', dueDate: '2026-12-19', kind: 'other_receivable', status: 'planned', certainty: 'expected', sourceKey: 'export-future' })
    let forecast = buildCashFlowForecast(data, { startDate: '2026-12-15', horizonDays: 30 })
    expect(forecast.events.find((event) => event.sourceId === 'pos-card')).toMatchObject({ date: '2026-12-18', certainty: 'expected', amountMinor: r(10000) })
    expect(forecast.events.find((event) => event.sourceId === 'fx-obligation-future')).toMatchObject({ date: '2026-12-19', certainty: 'expected', amountMinor: r(270000) })
    data.fxPayouts[0] = { ...data.fxPayouts[0], bankCreditMinor: r(270000), receivedAt: '2026-12-19' }
    forecast = buildCashFlowForecast(data, { startDate: '2026-12-15', horizonDays: 30 })
    expect(forecast.events.filter((event) => event.sourceId === 'export-future' || event.sourceId === 'payout-future')).toHaveLength(1)
    expect(forecast.events.find((event) => event.sourceId === 'payout-future')?.certainty).toBe('actual')
    expect(forecast.events.some((event) => event.sourceId === 'fx-obligation-future')).toBe(false)
  })

  it('does not count a bill and its linked scheduled obligation twice, and preserves currencies', () => {
    const data = createDemoBusinessData()
    data.businessProfiles[0].snapshotDate = '2026-12-15'
    data.supplierBills = [{ id: 'bill-one', supplierId: 'supplier', billNumber: 'BILL-1', issueDate: '2026-12-15', dueDate: '2026-12-20', amountMinor: r(5000), currency: 'PKR', status: 'unpaid', provenance: 'manual', createdAt: timestamp, updatedAt: timestamp }]
    data.financialObligations.push({ id: 'bill-obligation', name: 'Bill one', amountMinor: r(5000), currency: 'PKR', dueDate: '2026-12-20', kind: 'supplier', status: 'planned', certainty: 'expected', sourceKey: 'bill-one' })
    data.supplierBills.push({ id: 'foreign-bill', supplierId: 'supplier', billNumber: 'USD-1', issueDate: '2026-12-15', dueDate: '2026-12-20', amountMinor: 50000, currency: 'USD', status: 'unpaid', provenance: 'manual', createdAt: timestamp, updatedAt: timestamp })
    const forecast = buildCashFlowForecast(data, { startDate: '2026-12-15', horizonDays: 30 })
    expect(forecast.events.filter((event) => event.sourceId === 'bill-one' || event.sourceId === 'bill-obligation')).toHaveLength(1)
    expect(forecast.events.some((event) => event.sourceId === 'foreign-bill')).toBe(false)
  })

  it('Checkpoint 9: counts a linked outgoing FX supplier payment once instead of duplicating its payable', () => {
    const data = createDemoBusinessData()
    data.businessProfiles[0].snapshotDate = '2026-12-15'
    data.supplierBills = [{ id: 'fx-supplier-bill', supplierId: 'supplier', billNumber: 'FX-BILL-1', issueDate: '2026-12-15', dueDate: '2026-12-20', amountMinor: r(5000), currency: 'PKR', status: 'unpaid', provenance: 'manual', createdAt: timestamp, updatedAt: timestamp }]
    data.importFxPayments = [{ id: 'fx-supplier-payment', reference: 'GOT-LINKED-1', supplierId: 'supplier', supplierBillId: 'fx-supplier-bill', currency: 'USD', principalMinor: 50000, foreignFeesMinor: 500, bankDebitMinor: r(5000), customsFreightMinor: 0, transferDate: '2026-12-18', expectedDate: '2026-12-18', status: 'planned', skuAllocations: [], provenance: 'manual', createdAt: timestamp, updatedAt: timestamp }]
    data.financialObligations.push({ id: 'fx-supplier-payable', name: 'FX supplier payable', amountMinor: r(5000), currency: 'PKR', dueDate: '2026-12-20', kind: 'supplier', status: 'planned', certainty: 'expected', sourceKey: 'fx-supplier-bill' })

    const forecast = buildCashFlowForecast(data, { startDate: '2026-12-15', horizonDays: 30 })
    const relatedOutflows = forecast.events.filter((event) => event.kind === 'outgoing' && ['fx-supplier-bill', 'fx-supplier-payable', 'fx-supplier-payment'].includes(event.sourceId))

    expect(relatedOutflows).toHaveLength(1)
    expect(relatedOutflows[0]).toMatchObject({ sourceId: 'fx-supplier-payable', amountMinor: r(5000), date: '2026-12-20' })
    expect(relatedOutflows.reduce((sum, event) => sum + event.amountMinor, 0)).toBe(r(5000))
  })

  it('exposes an explicit score methodology version without changing historical weights', () => {
    const result = calculateReadinessScore(createDemoBusinessData())
    expect(result.methodologyVersion).toBe(KAROBAR_SCORE_METHOD_VERSION)
    expect(result.validCategoryCount).toBe(5)
  })

  it('stores the outgoing USD payable in its currency and forecasts PKR remittance and freight once', async () => {
    const data = createDemoBusinessData()
    data.businessProfiles[0].snapshotDate = '2026-12-15'
    await replaceAllBusinessData(data)
    await saveImportFxPayment({
      reference: 'GOT-500', currency: 'USD', principalMinor: 50000, foreignFeesMinor: 500,
      principalRateMinorPerUnit: 28300, feeRateMinorPerUnit: 28000, customsFreightMinor: r(15000),
      transferDate: '2027-01-03', expectedDate: '2027-01-03', customsFreightDate: '2027-01-05', status: 'planned', skuAllocations: [],
    })
    const saved = await getAllBusinessData()
    const record = saved.importFxPayments?.[0]
    expect(record).toMatchObject({ currency: 'USD', principalMinor: 50000, foreignFeesMinor: 500, bankDebitMinor: r(142900), customsFreightMinor: r(15000) })
    const forecast = buildCashFlowForecast(saved, { startDate: '2026-12-15', horizonDays: 90 })
    expect(forecast.events.filter((event) => event.sourceId === record?.id)).toHaveLength(2)
    expect(forecast.events.find((event) => event.id === `import-fx:${record?.id}`)?.amountMinor).toBe(r(142900))
    expect(forecast.events.find((event) => event.id === `import-fx-freight:${record?.id}`)?.amountMinor).toBe(r(15000))
  })

  it('matches the master Shop Overview closing-stock and variant reorder figures', () => {
    const overview = buildShopOverview(nisaFixture(), { preset: 'custom', customStart: '2026-12-01', customEnd: '2026-12-15', comparePrevious: false })

    expect(overview.kpis.netSalesMinor).toBe(r(306500))
    expect(overview.kpis.grossProfitMinor).toBe(r(144130))
    expect(overview.kpis.contributionMinor).toBe(r(126700))
    expect(overview.kpis.operatingProfitMinor).toBe(r(24200))
    expect(overview.kpis.grossUnitsSold).toBe(96)
    expect(overview.kpis.netUnitsSold).toBe(95)
    expect(overview.stockHealth.totalSellableUnits).toBe(173)
    expect(overview.stockHealth.totalStockValueMinor).toBe(r(344806))
    expect(overview.stockHealth.lowStockItems).toEqual(expect.arrayContaining([
      expect.objectContaining({ variantId: 'variant-cs-wht-l', sku: 'CS-WHT-L', physicalStock: 9, reorderLevel: 12 }),
    ]))
  })

  it('exposes exact Nisa cross-module records to Ask KAROBAR without alternate math', () => {
    const data = nisaFixture()
    const sales = executeCopilotTools(data, 'Summarize sales and show the top products')
    const settlement = executeCopilotTools(data, 'Summarize settlement and courier fee variance')

    expect(sales.flatMap((result) => result.facts).some((fact) => fact.value.includes('306500') || fact.value.includes('306,500'))).toBe(true)
    expect(sales.flatMap((result) => result.sources).some((source) => source.path === '/')).toBe(true)
    expect(settlement.flatMap((result) => result.sources).some((source) => source.path === '/settlements')).toBe(true)
  })
})
