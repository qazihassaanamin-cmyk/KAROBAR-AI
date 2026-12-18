import type { SharedBusinessData } from '../types/data'

const now = '2026-12-17T00:00:00.000Z'
const rupees = (amount: number) => amount * 100

export const DEMO_BUSINESS_ID = 'business-ahsan-clothing'

export function createDemoBusinessData(): SharedBusinessData {
  const products: SharedBusinessData['products'] = [
    { id: 'product-sh-blk', sku: 'SH-BLK', name: 'Black Shirt', currency: 'PKR', sellingPriceMinor: rupees(2500), purchaseCostMinor: rupees(1200), packagingCostMinor: rupees(100), deliveryCostMinor: rupees(150), otherVariableCostMinor: rupees(50), totalVariableCostMinor: rupees(1500), openingStock: 100, physicalStock: 98, reservedStock: 0, reorderLevel: 10, active: true, provenance: 'demo', updatedAt: now },
    { id: 'product-tr-blu', sku: 'TR-BLU', name: 'Blue Trousers', currency: 'PKR', sellingPriceMinor: rupees(3500), purchaseCostMinor: rupees(1600), packagingCostMinor: rupees(100), deliveryCostMinor: rupees(200), otherVariableCostMinor: rupees(100), totalVariableCostMinor: rupees(2000), openingStock: 60, physicalStock: 57, reservedStock: 0, reorderLevel: 10, active: true, provenance: 'demo', updatedAt: now },
    { id: 'product-jk-blk', sku: 'JK-BLK', name: 'Black Jacket', currency: 'PKR', sellingPriceMinor: rupees(6000), purchaseCostMinor: rupees(3000), packagingCostMinor: rupees(150), deliveryCostMinor: rupees(250), otherVariableCostMinor: rupees(100), totalVariableCostMinor: rupees(3500), openingStock: 20, physicalStock: 20, reservedStock: 0, reorderLevel: 5, active: true, provenance: 'demo', updatedAt: now },
  ]

  const orders: SharedBusinessData['orders'] = [
    { id: 'O-101', customerId: 'customer-ahsan-demo', channel: 'cod', staffId: undefined, orderDate: '2026-12-17', status: 'confirmed', paymentMethod: 'cod', fulfilmentStatus: 'dispatched', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: rupees(5000), tenderTotalMinor: 0, changeDueMinor: 0, expectedCourierFeeMinor: rupees(250), expectedNetSettlementMinor: rupees(4750), trackingNumber: undefined, consignmentNumber: undefined, courierPartner: undefined, dispatchDate: '2026-12-17', deliveryDate: undefined, returnStatus: 'none', provenance: 'demo', createdAt: now, updatedAt: now },
    { id: 'O-102', customerId: 'customer-ahsan-demo', channel: 'cod', staffId: undefined, orderDate: '2026-12-17', status: 'confirmed', paymentMethod: 'cod', fulfilmentStatus: 'dispatched', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: rupees(7000), tenderTotalMinor: 0, changeDueMinor: 0, expectedCourierFeeMinor: rupees(250), expectedNetSettlementMinor: rupees(6750), trackingNumber: undefined, consignmentNumber: undefined, courierPartner: undefined, dispatchDate: '2026-12-17', deliveryDate: undefined, returnStatus: 'none', provenance: 'demo', createdAt: now, updatedAt: now },
    { id: 'O-103', customerId: 'customer-ahsan-demo', channel: 'cod', staffId: undefined, orderDate: '2026-12-17', status: 'confirmed', paymentMethod: 'cod', fulfilmentStatus: 'dispatched', currency: 'PKR', discountMinor: 0, shippingMinor: 0, grossTotalMinor: rupees(3500), tenderTotalMinor: 0, changeDueMinor: 0, expectedCourierFeeMinor: rupees(250), expectedNetSettlementMinor: rupees(3250), trackingNumber: undefined, consignmentNumber: undefined, courierPartner: undefined, dispatchDate: '2026-12-17', deliveryDate: undefined, returnStatus: 'none', provenance: 'demo', createdAt: now, updatedAt: now },
  ]

  const orderItems: SharedBusinessData['orderItems'] = [
    { id: 'item-o101-shirt', orderId: 'O-101', productId: 'product-sh-blk', quantity: 2, unitPriceMinor: rupees(2500), discountMinor: 0, lineTotalMinor: rupees(5000) },
    { id: 'item-o102-trousers', orderId: 'O-102', productId: 'product-tr-blu', quantity: 2, unitPriceMinor: rupees(3500), discountMinor: 0, lineTotalMinor: rupees(7000) },
    { id: 'item-o103-trouser', orderId: 'O-103', productId: 'product-tr-blu', quantity: 1, unitPriceMinor: rupees(3500), discountMinor: 0, lineTotalMinor: rupees(3500) },
  ]

  return {
    businessProfiles: [{ id: DEMO_BUSINESS_ID, name: 'Ahsan Clothing Store', countryCode: 'PK', baseCurrency: 'PKR', businessType: 'online_cod_clothing', snapshotDate: '2026-12-17', provenance: 'demo', createdAt: now, updatedAt: now }],
    customers: [{ id: 'customer-ahsan-demo', displayName: 'Demo COD Customers', countryCode: 'PK', provenance: 'demo', createdAt: now, updatedAt: now }],
    products,
    productCostHistory: products.map((product, index) => ({ id: `cost-history-${index + 1}`, productId: product.id, effectiveDate: '2026-12-17', purchaseCostMinor: product.purchaseCostMinor, packagingCostMinor: product.packagingCostMinor, deliveryCostMinor: product.deliveryCostMinor, otherVariableCostMinor: product.otherVariableCostMinor, currency: 'PKR', source: 'demo' })),
    stockMovements: [
      { id: 'stock-o101-dispatch', productId: 'product-sh-blk', quantity: 2, kind: 'dispatch', sourceKey: 'O-101', occurredAt: '2026-12-17T00:00:00.000Z', note: 'Dispatched quantity; opening stock 100.', provenance: 'demo' },
      { id: 'stock-o102-dispatch', productId: 'product-tr-blu', quantity: 2, kind: 'dispatch', sourceKey: 'O-102', occurredAt: '2026-12-17T00:00:00.000Z', note: 'Dispatched quantity; opening stock 60.', provenance: 'demo' },
      { id: 'stock-o103-dispatch', productId: 'product-tr-blu', quantity: 1, kind: 'dispatch', sourceKey: 'O-103', occurredAt: '2026-12-17T00:00:00.000Z', note: 'Dispatched quantity; opening stock 60.', provenance: 'demo' },
    ],
    orders,
    orderItems,
    invoices: [],
    invoiceLines: [],
    paymentRecords: [
      { id: 'payment-b01', payerType: 'bank', payerReference: 'B-01', paidAt: '2026-12-17', amountMinor: rupees(11000), currency: 'PKR', method: 'bank_credit', sourceKey: 'B-01', provenance: 'demo' },
      { id: 'payment-b02', payerType: 'bank', payerReference: 'B-02', paidAt: '2026-12-17', amountMinor: rupees(3000), currency: 'PKR', method: 'bank_credit', sourceKey: 'B-02', provenance: 'demo' },
    ],
    courierSettlementLines: [
      { id: 'courier-o101', courierName: 'Demo Courier', orderId: 'O-101', batchId: 'batch-demo-cod', expectedNetMinor: rupees(4750), reportedNetMinor: rupees(4750), currency: 'PKR', settlementDate: '2026-12-17', status: 'matched' },
      { id: 'courier-o102', courierName: 'Demo Courier', orderId: 'O-102', batchId: 'batch-demo-cod', expectedNetMinor: rupees(6750), reportedNetMinor: rupees(6250), currency: 'PKR', settlementDate: '2026-12-17', status: 'issue', issueType: 'unexpected_deduction', issueAmountMinor: rupees(500) },
      { id: 'courier-o103', courierName: 'Demo Courier', orderId: 'O-103', batchId: 'batch-demo-cod', expectedNetMinor: rupees(3250), reportedNetMinor: rupees(3250), currency: 'PKR', settlementDate: '2026-12-17', status: 'partial' },
    ],
    settlementBatches: [{ id: 'batch-demo-cod', reference: 'COD-DEMO-DEC-2026', courierName: 'Demo Courier', reportedTotalMinor: rupees(14250), settlementDate: '2026-12-17', currency: 'PKR', provenance: 'demo' }],
    bankTransactions: [
      { id: 'bank-b01', bankReference: 'B-01', postedAt: '2026-12-17', amountMinor: rupees(11000), currency: 'PKR', direction: 'credit', provenance: 'demo' },
      { id: 'bank-b02', bankReference: 'B-02', postedAt: '2026-12-17', amountMinor: rupees(3000), currency: 'PKR', direction: 'credit', provenance: 'demo' },
    ],
    bankAllocations: [
      { id: 'allocation-b01-o101', bankTransactionId: 'bank-b01', courierSettlementLineId: 'courier-o101', orderId: 'O-101', allocatedMinor: rupees(4750), currency: 'PKR', allocationType: 'demo' },
      { id: 'allocation-b01-o102', bankTransactionId: 'bank-b01', courierSettlementLineId: 'courier-o102', orderId: 'O-102', allocatedMinor: rupees(6250), currency: 'PKR', allocationType: 'demo' },
      { id: 'allocation-b02-o103', bankTransactionId: 'bank-b02', courierSettlementLineId: 'courier-o103', orderId: 'O-103', allocatedMinor: rupees(3000), currency: 'PKR', allocationType: 'partial' },
    ],
    expenses: [
      { id: 'expense-rent', date: '2027-01-01', category: 'rent', description: 'Rent', amountMinor: rupees(40000), currency: 'PKR', recurrence: 'monthly', status: 'planned', provenance: 'demo' },
      { id: 'expense-salaries', date: '2026-12-25', category: 'salaries', description: 'Salaries', amountMinor: rupees(60000), currency: 'PKR', recurrence: 'monthly', status: 'planned', provenance: 'demo' },
      { id: 'expense-utilities', date: '2026-12-28', category: 'utilities', description: 'Utilities', amountMinor: rupees(15000), currency: 'PKR', recurrence: 'monthly', status: 'planned', provenance: 'demo' },
      { id: 'expense-other', date: '2026-12-17', category: 'other_fixed', description: 'Other fixed expenses', amountMinor: rupees(15000), currency: 'PKR', recurrence: 'monthly', status: 'planned', provenance: 'demo' },
    ],
    financialObligations: [
      { id: 'opening-cash', name: 'Opening available cash and bank balance', amountMinor: rupees(100000), currency: 'PKR', dueDate: '2026-12-17', kind: 'other_receivable', status: 'received', certainty: 'actual', sourceKey: 'opening-cash' },
      { id: 'cash-o103-250', name: 'Remaining bank settlement for O-103', amountMinor: rupees(250), currency: 'PKR', dueDate: '2026-12-20', kind: 'other_receivable', status: 'planned', certainty: 'expected', sourceKey: 'O-103' },
      { id: 'cash-other-30000', name: 'Other receivable', amountMinor: rupees(30000), currency: 'PKR', dueDate: '2026-12-22', kind: 'other_receivable', status: 'planned', certainty: 'expected' },
      { id: 'cash-supplier-20000', name: 'Supplier payment', amountMinor: rupees(20000), currency: 'PKR', dueDate: '2026-12-19', kind: 'supplier', status: 'planned', certainty: 'planned' },
      { id: 'cash-salary-15000', name: 'Salaries', amountMinor: rupees(15000), currency: 'PKR', dueDate: '2026-12-25', kind: 'salary', status: 'planned', certainty: 'planned' },
      { id: 'cash-utility-5000', name: 'Utilities', amountMinor: rupees(5000), currency: 'PKR', dueDate: '2026-12-28', kind: 'utility', status: 'planned', certainty: 'planned' },
      { id: 'cash-rent-10000', name: 'Rent', amountMinor: rupees(10000), currency: 'PKR', dueDate: '2027-01-01', kind: 'rent', status: 'planned', certainty: 'planned' },
    ],
    exportInvoices: [{ id: 'export-demo-001', reference: 'FX-DEMO-001', invoiceCurrency: 'USD', invoiceAmountMinor: 100000, invoiceDate: '2026-12-17', provider: 'Demo Payment Provider', providerFeeMinor: 2500, providerFeeCurrency: 'USD', netPayoutMinor: 97500, netPayoutCurrency: 'USD', referenceNumber: 'DEMO-FX-REFERENCE', paymentDate: '2026-12-17', payoutDate: '2026-12-17', provenance: 'demo' }],
    fxPayoutAllocations: [],
    fxPayouts: [{ id: 'fx-payout-demo-001', exportInvoiceId: 'export-demo-001', bankCreditMinor: rupees(270000), bankCreditCurrency: 'PKR', receivedAt: '2026-12-17', benchmarkRateMinorPerUnit: rupees(280), benchmarkRateDate: '2026-12-17', benchmarkRateSource: 'Fictional user-entered benchmark', realizedRateMinorPerUnit: 27692, benchmarkValueMinor: rupees(273000), differenceAgainstBenchmarkMinor: rupees(3000), providerReference: 'DEMO-PROVIDER-001', bankReference: 'DEMO-BANK-001', provenance: 'demo' }],
    prcRecords: [{ id: 'prc-demo-placeholder', type: 'ePRC', reference: 'FICTIONAL-DEMO-PLACEHOLDER', status: 'demonstration_placeholder', exportInvoiceId: 'export-demo-001', evidenceDocumentId: 'evidence-demo-prc', note: 'Fictional demonstration placeholder only. It is not an official or issued ePRC.' }],
    evidenceDocuments: [{ id: 'evidence-demo-prc', name: 'Demo ePRC register placeholder', reference: 'FICTIONAL-DEMO-PLACEHOLDER', kind: 'eprc_register', isDemoPlaceholder: true, uploadedAt: now, note: 'No official document is represented or issued.' }],
    importBatches: [],
    reconciliationIssues: [
      { id: 'issue-courier-o102', type: 'unexpected_courier_deduction', orderId: 'O-102', courierSettlementLineId: 'courier-o102', amountMinor: rupees(500), currency: 'PKR', stage: 'courier_to_order', status: 'open', explanation: 'Courier reported O-102 net as PKR 6,250 against an expected PKR 6,750. This PKR 500 is an unexplained additional deduction.' },
      { id: 'issue-bank-o103', type: 'bank_outstanding', orderId: 'O-103', bankTransactionId: 'bank-b02', courierSettlementLineId: 'courier-o103', amountMinor: rupees(250), currency: 'PKR', stage: 'bank_to_courier', status: 'open', explanation: 'The courier-reported O-103 settlement is PKR 3,250, but the bank allocation for this order is PKR 3,000. PKR 250 remains outstanding at the courier-to-bank stage.' },
    ],
    profitabilityPlans: [{
      id: 'profitability-demo-mix',
      name: 'Ahsan Clothing Store 50/30/20 sales mix',
      currency: 'PKR',
      monthlyFixedCostMinor: rupees(130000),
      targetOperatingProfitMinor: rupees(100000),
      weightedAverageSellingPriceMinor: rupees(3500),
      weightedAverageVariableCostMinor: rupees(2050),
      weightedAverageContributionMinor: rupees(1450),
      contributionMarginBasisPoints: 4143,
      breakEvenEquivalentUnits: 90,
      breakEvenRevenueMinor: rupees(313793.10),
      targetProfitEquivalentUnits: 159,
      exactWholeProductMix: [
        { productId: 'product-sh-blk', quantity: 80 },
        { productId: 'product-tr-blu', quantity: 48 },
        { productId: 'product-jk-blk', quantity: 32 },
      ],
      breakEvenWholeProductMix: [
        { productId: 'product-sh-blk', quantity: 45 },
        { productId: 'product-tr-blu', quantity: 27 },
        { productId: 'product-jk-blk', quantity: 18 },
      ],
      provenance: 'demo',
    }],
    cashFlowScenarios: [
      {
        id: 'cash-base-demo',
        name: 'Base 30-day forecast',
        currency: 'PKR',
        snapshotDate: '2026-12-17',
        openingCashMinor: rupees(100000),
        horizonDays: 30,
        closingCashMinor: rupees(80250),
        kind: 'base',
        changes: [],
        provenance: 'demo',
      },
      {
        id: 'cash-stress-demo',
        name: 'Delay O-103 settlement and add expense',
        currency: 'PKR',
        snapshotDate: '2026-12-17',
        openingCashMinor: rupees(100000),
        horizonDays: 30,
        closingCashMinor: rupees(68250),
        kind: 'stress',
        changes: [
          { kind: 'delay_inflow', obligationId: 'cash-o103-250', date: '2027-01-03', amountMinor: rupees(250) },
          { kind: 'add_expense', date: '2026-12-22', amountMinor: rupees(12000) },
        ],
        provenance: 'demo',
      },
    ],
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
  }
}
