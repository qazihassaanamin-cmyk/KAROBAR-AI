import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PRODUCT_SEGMENT_CONFIG,
  DEFAULT_RFM_CONFIG,
  calculateShopAnalytics,
  resolveAnalyticsWindow,
} from '../domain/shopAnalytics'
import { rupeesToMinor } from '../domain/sales'
import type { Order, OrderItem, Product, ProductVariant, SharedBusinessData } from '../types/data'

const SNAPSHOT = '2026-12-15'

function emptyData(): SharedBusinessData {
  return {
    businessProfiles: [{
      id: 'biz-1',
      name: 'Nisa Apparel Test',
      countryCode: 'PK',
      baseCurrency: 'PKR',
      businessType: 'Retail Shop',
      snapshotDate: SNAPSHOT,
      provenance: 'manual',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-12-15T00:00:00Z',
    }],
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
    locations: [],
    productVariants: [],
    stockBalances: [],
    purchaseOrders: [],
    purchaseOrderLines: [],
    goodsReceipts: [],
    goodsReceiptLines: [],
    landedCostAllocations: [],
    purchaseReturns: [],
    orderTenders: [],
    cashDrawerSessions: [],
    saleReturns: [],
  }
}

function makeProduct(overrides: Partial<Product> & { id: string; sku: string; name: string }): Product {
  return {
    currency: 'PKR',
    sellingPriceMinor: rupeesToMinor(2000),
    purchaseCostMinor: rupeesToMinor(1000),
    packagingCostMinor: 0,
    deliveryCostMinor: 0,
    otherVariableCostMinor: 0,
    totalVariableCostMinor: rupeesToMinor(1000),
    openingStock: 50,
    physicalStock: 50,
    reservedStock: 0,
    reorderLevel: 5,
    active: true,
    category: 'Apparel',
    provenance: 'manual',
    updatedAt: '2026-12-15T00:00:00Z',
    ...overrides,
  }
}

function makeVariant(overrides: Partial<ProductVariant> & { id: string; productId: string; sku: string; displayName: string }): ProductVariant {
  return {
    attributes: {},
    currency: 'PKR',
    sellingPriceMinor: rupeesToMinor(2000),
    purchaseCostMinor: rupeesToMinor(1000),
    packagingCostMinor: 0,
    deliveryCostMinor: 0,
    otherVariableCostMinor: 0,
    reorderLevel: 5,
    physicalStock: 50,
    reservedStock: 0,
    active: true,
    provenance: 'manual',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-12-15T00:00:00Z',
    ...overrides,
  }
}

function makeOrder(overrides: Partial<Order> & { id: string; orderDate: string }): Order {
  return {
    channel: 'pos',
    status: 'confirmed',
    paymentMethod: 'cash',
    fulfilmentStatus: 'delivered',
    currency: 'PKR',
    discountMinor: 0,
    shippingMinor: 0,
    grossTotalMinor: 0,
    tenderTotalMinor: 0,
    changeDueMinor: 0,
    expectedCourierFeeMinor: 0,
    expectedNetSettlementMinor: 0,
    provenance: 'manual',
    createdAt: `${overrides.orderDate}T10:00:00Z`,
    updatedAt: `${overrides.orderDate}T10:00:00Z`,
    ...overrides,
  }
}

function makeItem(overrides: Partial<OrderItem> & { id: string; orderId: string; productId: string; quantity: number; unitPriceMinor: number }): OrderItem {
  const discountMinor = overrides.discountMinor ?? 0
  return {
    discountMinor,
    lineTotalMinor: Math.max(0, overrides.unitPriceMinor * overrides.quantity - discountMinor),
    ...overrides,
  }
}

describe('Shop Analytics & Segmentation (Workstream E)', () => {
  it('returns honest empty results with no fabricated segments or counts', () => {
    const data = emptyData()
    data.businessProfiles = []
    const result = calculateShopAnalytics(data, { preset: '90d' })

    expect(result.hasBusiness).toBe(false)
    expect(result.totals.completedOrderCount).toBe(0)
    expect(result.totals.averageOrderValueMinor).toBeNull()
    expect(result.totals.repeatPurchaseRatePercent).toBeNull()
    expect(result.totals.sellThroughPercent).toBeNull()
    expect(result.rfm.rows).toEqual([])
    expect(result.products.rows).toEqual([])
    expect(result.suppliers.rows).toEqual([])
  })

  it('classifies all 7 RFM segments accurately and never labels insufficient history as At Risk', () => {
    const data = emptyData()
    data.customers = [
      { id: 'c-vip', displayName: 'Hira VIP', countryCode: 'PK', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' },
      { id: 'c-loyal', displayName: 'Ayesha Loyal', countryCode: 'PK', openingBalanceMinor: rupeesToMinor(25000), openingDueDate: '2026-12-01', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' },
      { id: 'c-pot', displayName: 'Zara Potential', countryCode: 'PK', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' },
      { id: 'c-new', displayName: 'Maha New', countryCode: 'PK', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' },
      { id: 'c-risk', displayName: 'Noor AtRisk', countryCode: 'PK', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' },
      { id: 'c-dorm', displayName: 'Sana Dormant', countryCode: 'PK', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' },
      { id: 'c-ins-0', displayName: 'Zero History', countryCode: 'PK', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' },
      { id: 'c-ins-1', displayName: 'One Old Order', countryCode: 'PK', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' },
    ]
    data.products = [makeProduct({ id: 'p1', sku: 'SH-1', name: 'Shirt', sellingPriceMinor: rupeesToMinor(12000), purchaseCostMinor: rupeesToMinor(5000) })]

    const addSale = (id: string, customerId: string | undefined, orderDate: string, pricePkr: number, extra?: Partial<Order>) => {
      data.orders.push(makeOrder({ id, customerId, orderDate, grossTotalMinor: rupeesToMinor(pricePkr), ...extra }))
      data.orderItems.push(makeItem({ id: `item-${id}`, orderId: id, productId: 'p1', quantity: 1, unitPriceMinor: rupeesToMinor(pricePkr) }))
    }

    // VIP: 4 recent orders totaling PKR 48,000, latest 5d ago
    addSale('o-vip-1', 'c-vip', '2026-11-20', 12000)
    addSale('o-vip-2', 'c-vip', '2026-11-28', 12000)
    addSale('o-vip-3', 'c-vip', '2026-12-05', 12000)
    addSale('o-vip-4', 'c-vip', '2026-12-10', 12000)

    // Loyal: 2 orders totaling PKR 20,000, latest 20d ago + separate overdue Khata balance
    addSale('o-loy-1', 'c-loyal', '2026-10-15', 10000)
    addSale('o-loy-2', 'c-loyal', '2026-11-25', 10000)

    // Potential Loyalist: 2 orders totaling PKR 10,000 (below loyalMinSpend), latest 10d ago
    addSale('o-pot-1', 'c-pot', '2026-11-20', 5000)
    addSale('o-pot-2', 'c-pot', '2026-12-05', 5000)

    // New: 1 order 3d ago, no prior history
    addSale('o-new-1', 'c-new', '2026-12-12', 4500)

    // At Risk: 2 orders, latest 51d ago (between 45 and 90 days)
    addSale('o-risk-1', 'c-risk', '2026-09-25', 10000)
    addSale('o-risk-2', 'c-risk', '2026-10-25', 10000)

    // Dormant: 2 orders BEFORE 90-day window (startDate = 2026-09-17)
    addSale('o-dorm-1', 'c-dorm', '2026-07-01', 8000)
    addSale('o-dorm-2', 'c-dorm', '2026-08-15', 8000)

    // Insufficient history: 1 old order outside window
    addSale('o-ins-1', 'c-ins-1', '2026-08-01', 5000)

    // Walk-in order (no customerId)
    addSale('o-walkin', undefined, '2026-12-14', 3000)

    // Excluded draft / cancelled / failed orders
    addSale('o-draft', 'c-new', '2026-12-14', 50000, { status: 'draft' })
    addSale('o-cancel', 'c-new', '2026-12-14', 50000, { status: 'cancelled', fulfilmentStatus: 'cancelled' })
    addSale('o-fail', 'c-new', '2026-12-14', 50000, { fulfilmentStatus: 'failed' })

    const result = calculateShopAnalytics(data, { preset: '90d' }, DEFAULT_RFM_CONFIG)
    const byId = new Map(result.rfm.rows.map((row) => [row.customerId, row]))

    expect(byId.get('c-vip')?.segment).toBe('champions_vip')
    expect(byId.get('c-loyal')?.segment).toBe('loyal')
    expect(byId.get('c-loyal')?.balanceOutstandingMinor).toBe(rupeesToMinor(25000))
    expect(byId.get('c-loyal')?.overdueBalanceMinor).toBe(rupeesToMinor(25000))
    expect(byId.get('c-pot')?.segment).toBe('potential_loyalist')
    expect(byId.get('c-new')?.segment).toBe('new')
    expect(byId.get('c-new')?.ordersInPeriod).toBe(1) // Draft/cancelled/failed excluded
    expect(byId.get('c-risk')?.segment).toBe('at_risk')
    expect(byId.get('c-dorm')?.segment).toBe('dormant')
    expect(byId.get('c-ins-0')?.segment).toBe('insufficient_history')
    expect(byId.get('c-ins-1')?.segment).toBe('insufficient_history')

    // Walk-in tracked separately, never faked as a customer
    expect(result.rfm.unassignedOrderCount).toBe(1)
    expect(result.rfm.unassignedNetSalesMinor).toBe(rupeesToMinor(3000))
    expect(result.rfm.excludedOrderCount).toBe(3)

    // New vs returning and repeat purchase rate across named active buyers
    // Active named buyers in 90d: c-vip, c-loyal, c-pot, c-new, c-risk (5 buyers; c-vip/c-loyal/c-pot/c-risk have >=2 orders = 4 repeat)
    expect(result.rfm.activeBuyersCount).toBe(5)
    expect(result.rfm.repeatBuyersCount).toBe(4)
    expect(result.rfm.repeatPurchaseRatePercent).toBe(80)
  })

  it('deducts line discounts, allocated order discounts, and SaleReturn refunds without double counting movements', () => {
    const data = emptyData()
    data.customers = [{ id: 'c1', displayName: 'Ali', countryCode: 'PK', provenance: 'manual', createdAt: '2026-01-01', updatedAt: '2026-12-15' }]
    data.locations = [{ id: 'loc-1', name: 'Main Shop', kind: 'shop', isDefault: true, active: true, createdAt: '2026-01-01', updatedAt: '2026-12-15' }]
    data.products = [makeProduct({ id: 'p1', sku: 'SKU-P1', name: 'Kurta', sellingPriceMinor: rupeesToMinor(5000), purchaseCostMinor: rupeesToMinor(2000) })]
    data.productVariants = [makeVariant({ id: 'v1', productId: 'p1', sku: 'SKU-V1', displayName: 'Black / M', sellingPriceMinor: rupeesToMinor(5000), purchaseCostMinor: rupeesToMinor(2000) })]
    data.stockBalances = [{ id: 'sb1', variantId: 'v1', productId: 'p1', locationId: 'loc-1', onHand: 10, reserved: 2, incoming: 0, inTransit: 0, damagedQuarantined: 1, returnedAwaitingInspection: 0, updatedAt: '2026-12-15' }]

    data.orders = [makeOrder({
      id: 'o-ret',
      customerId: 'c1',
      channel: 'pos',
      staffId: 'cashier-sara',
      orderDate: '2026-12-10',
      discountMinor: rupeesToMinor(1000), // Order-level discount
      grossTotalMinor: rupeesToMinor(13000),
    })]
    data.orderItems = [makeItem({
      id: 'oi-1',
      orderId: 'o-ret',
      productId: 'p1',
      variantId: 'v1',
      locationId: 'loc-1',
      sku: 'SKU-V1',
      quantity: 3, // gross 15,000
      unitPriceMinor: rupeesToMinor(5000),
      discountMinor: rupeesToMinor(1000), // line disc 1,000 => subtotal 14,000 - order disc 1,000 => 13,000
    })]
    data.saleReturns = [{
      id: 'sr-1',
      originalOrderId: 'o-ret',
      originalOrderItemId: 'oi-1',
      variantId: 'v1',
      locationId: 'loc-1',
      quantity: 1,
      reason: 'Size issue',
      status: 'refunded',
      inspectionResult: 'sellable',
      refundAmountMinor: rupeesToMinor(4000),
      createdAt: '2026-12-12T10:00:00Z',
    }]
    // Matching stock movement created by posRepository must NOT be double counted
    data.stockMovements = [{
      id: 'sm-sr-1',
      productId: 'p1',
      variantId: 'v1',
      locationId: 'loc-1',
      quantity: 1,
      kind: 'sellable_return',
      sourceKey: 'sale-return:sr-1',
      occurredAt: '2026-12-12T10:00:00Z',
      note: 'Restocked return',
      provenance: 'manual',
    }]

    const result = calculateShopAnalytics(data, { preset: '30d' })
    // Gross 15,000 - line disc 1,000 - order disc 1,000 - refund 4,000 = 9,000
    expect(result.totals.grossRevenueMinor).toBe(rupeesToMinor(15000))
    expect(result.totals.discountsMinor).toBe(rupeesToMinor(2000))
    expect(result.totals.returnsMinor).toBe(rupeesToMinor(4000))
    expect(result.totals.netSalesMinor).toBe(rupeesToMinor(9000))
    expect(result.totals.netUnitsSold).toBe(2)
    expect(result.rfm.rows[0]?.netSpendInPeriodMinor).toBe(rupeesToMinor(9000))

    // Stock value separates sellable (8 × 2,000 = 16,000) from quarantined (1 × 2,000 = 2,000)
    expect(result.products.totals.sellableStockValueMinor).toBe(rupeesToMinor(16000))
    expect(result.products.totals.quarantinedStockValueMinor).toBe(rupeesToMinor(2000))
    expect(result.products.totals.totalOnHandValueMinor).toBe(rupeesToMinor(20000))

    // Sales breakdowns capture channel, location, staff, category, product, SKU
    expect(result.salesBreakdowns.byChannel[0]?.key).toBe('pos')
    expect(result.salesBreakdowns.byLocation[0]?.label).toBe('Main Shop')
    expect(result.salesBreakdowns.byStaff[0]?.key).toBe('cashier-sara')
    expect(result.salesBreakdowns.byCategory[0]?.label).toBe('Apparel')
    expect(result.salesBreakdowns.byProduct[0]?.key).toBe('p1')
    expect(result.salesBreakdowns.bySku[0]?.label).toBe('SKU-V1')
  })

  it('separates ABC by net revenue from ABC by contribution and gates XYZ on weekly history', () => {
    const data = emptyData()
    data.products = [
      makeProduct({ id: 'p-rev', sku: 'HIGH-REV', name: 'Low Margin Jacket', category: 'Outerwear', sellingPriceMinor: rupeesToMinor(10000), purchaseCostMinor: rupeesToMinor(9500) }),
      makeProduct({ id: 'p-con', sku: 'HIGH-CON', name: 'High Margin Scarf', category: 'Accessories', sellingPriceMinor: rupeesToMinor(4000), purchaseCostMinor: rupeesToMinor(500) }),
      makeProduct({ id: 'p-nocost', sku: 'NO-COST', name: 'Uncosted Item', category: 'Accessories', sellingPriceMinor: rupeesToMinor(2000), purchaseCostMinor: 0 }),
      makeProduct({ id: 'p-dead', sku: 'DEAD-1', name: 'Old Hat', category: 'Accessories', sellingPriceMinor: rupeesToMinor(1500), purchaseCostMinor: rupeesToMinor(500), physicalStock: 20 }),
    ]
    data.productVariants = [
      makeVariant({ id: 'v-rev', productId: 'p-rev', sku: 'HIGH-REV', displayName: 'Default', sellingPriceMinor: rupeesToMinor(10000), purchaseCostMinor: rupeesToMinor(9500), physicalStock: 10 }),
      makeVariant({ id: 'v-con', productId: 'p-con', sku: 'HIGH-CON', displayName: 'Default', sellingPriceMinor: rupeesToMinor(4000), purchaseCostMinor: rupeesToMinor(500), physicalStock: 2 }),
      makeVariant({ id: 'v-nocost', productId: 'p-nocost', sku: 'NO-COST', displayName: 'Default', sellingPriceMinor: rupeesToMinor(2000), purchaseCostMinor: 0, physicalStock: 5 }),
      makeVariant({ id: 'v-dead', productId: 'p-dead', sku: 'DEAD-1', displayName: 'Default', sellingPriceMinor: rupeesToMinor(1500), purchaseCostMinor: rupeesToMinor(500), physicalStock: 20 }),
    ]

    // 4 orders across 4 distinct weeks
    data.orders = [
      makeOrder({ id: 'o1', orderDate: '2026-11-20' }),
      makeOrder({ id: 'o2', orderDate: '2026-11-27' }),
      makeOrder({ id: 'o3', orderDate: '2026-12-04' }),
      makeOrder({ id: 'o4', orderDate: '2026-12-11' }),
    ]
    data.orderItems = [
      // HIGH-REV: 1/week * 4 = 40,000 rev, 2,000 contrib (5% margin => low margin)
      makeItem({ id: 'i1', orderId: 'o1', productId: 'p-rev', variantId: 'v-rev', quantity: 1, unitPriceMinor: rupeesToMinor(10000) }),
      makeItem({ id: 'i2', orderId: 'o2', productId: 'p-rev', variantId: 'v-rev', quantity: 1, unitPriceMinor: rupeesToMinor(10000) }),
      makeItem({ id: 'i3', orderId: 'o3', productId: 'p-rev', variantId: 'v-rev', quantity: 1, unitPriceMinor: rupeesToMinor(10000) }),
      makeItem({ id: 'i4', orderId: 'o4', productId: 'p-rev', variantId: 'v-rev', quantity: 1, unitPriceMinor: rupeesToMinor(10000) }),
      // HIGH-CON: 2/week * 4 = 32,000 rev, 28,000 contrib (87.5% margin)
      makeItem({ id: 'i5', orderId: 'o1', productId: 'p-con', variantId: 'v-con', quantity: 2, unitPriceMinor: rupeesToMinor(4000) }),
      makeItem({ id: 'i6', orderId: 'o2', productId: 'p-con', variantId: 'v-con', quantity: 2, unitPriceMinor: rupeesToMinor(4000) }),
      makeItem({ id: 'i7', orderId: 'o3', productId: 'p-con', variantId: 'v-con', quantity: 2, unitPriceMinor: rupeesToMinor(4000) }),
      makeItem({ id: 'i8', orderId: 'o4', productId: 'p-con', variantId: 'v-con', quantity: 2, unitPriceMinor: rupeesToMinor(4000) }),
      // NO-COST: 1 sale with missing cost
      makeItem({ id: 'i9', orderId: 'o4', productId: 'p-nocost', variantId: 'v-nocost', quantity: 1, unitPriceMinor: rupeesToMinor(2000) }),
    ]

    // 15-day window => insufficient XYZ history
    const shortRes = calculateShopAnalytics(data, { preset: 'custom', customStart: '2026-12-01', customEnd: '2026-12-15' })
    expect(shortRes.products.xyzStatus).toBe('insufficient_history')
    expect(shortRes.products.rows.every((r) => r.xyzClass === 'insufficient_history')).toBe(true)

    // 28-day window => 4 comparable weeks => XYZ ready
    const fullRes = calculateShopAnalytics(
      data,
      { preset: 'custom', customStart: '2026-11-18', customEnd: '2026-12-15' },
      DEFAULT_RFM_CONFIG,
      DEFAULT_PRODUCT_SEGMENT_CONFIG,
    )
    expect(fullRes.products.xyzStatus).toBe('ready')
    expect(fullRes.products.abcByRevenue[0]?.sku).toBe('HIGH-REV')
    expect(fullRes.products.abcByContribution[0]?.sku).toBe('HIGH-CON')

    const revRow = fullRes.products.rows.find((r) => r.sku === 'HIGH-REV')!
    const conRow = fullRes.products.rows.find((r) => r.sku === 'HIGH-CON')!
    const noCostRow = fullRes.products.rows.find((r) => r.sku === 'NO-COST')!
    const deadRow = fullRes.products.rows.find((r) => r.sku === 'DEAD-1')!

    expect(revRow.xyzClass).toBe('X') // constant 1 unit/week => CV = 0
    expect(revRow.isLowMargin).toBe(true)
    expect(conRow.isStockoutRisk).toBe(true) // available 2 <= reorder level 5
    expect(noCostRow.contributionMinor).toBeNull()
    expect(noCostRow.isLowMargin).toBeNull()
    expect(noCostRow.abcContributionClass).toBe('unavailable')
    expect(deadRow.isDeadStock).toBe(true)
    expect(deadRow.stockAgeDays).toBeNull() // no receipt date => unknown

    // Category filter narrows results accurately
    const filtered = calculateShopAnalytics(data, { preset: 'custom', customStart: '2026-11-18', customEnd: '2026-12-15', category: 'Outerwear' })
    expect(filtered.products.rows).toHaveLength(1)
    expect(filtered.products.rows[0]?.sku).toBe('HIGH-REV')
    expect(filtered.totals.netSalesMinor).toBe(rupeesToMinor(40000))
  })

  it('computes supplier fill rate, damage rate, on-time rate, lead time, returns, and open payables', () => {
    const data = emptyData()
    data.suppliers = [{
      id: 'sup-1',
      name: 'Bismillah Textiles',
      openingBalanceMinor: 0,
      provenance: 'manual',
      createdAt: '2026-01-01',
      updatedAt: '2026-12-15',
    }]
    data.purchaseOrders = [{
      id: 'po-1',
      poNumber: 'PO-001',
      supplierId: 'sup-1',
      locationId: 'loc-1',
      orderDate: '2026-11-01',
      expectedDate: '2026-11-10',
      status: 'partially_received',
      currency: 'PKR',
      expectedShippingMinor: 0,
      expectedOtherCostMinor: 0,
      provenance: 'manual',
      createdAt: '2026-11-01',
      updatedAt: '2026-11-08',
    }]
    data.purchaseOrderLines = [{
      id: 'pol-1',
      purchaseOrderId: 'po-1',
      productId: 'p1',
      variantId: 'v1',
      orderedQty: 100,
      receivedQty: 80,
      unitCostMinor: rupeesToMinor(1000),
      discountMinor: 0,
    }]
    data.goodsReceipts = [{
      id: 'grn-1',
      grnNumber: 'GRN-001',
      purchaseOrderId: 'po-1',
      supplierId: 'sup-1',
      locationId: 'loc-1',
      receivedDate: '2026-11-08', // 7 days lead time, on time (<= Nov 10)
      status: 'confirmed',
      sourceKey: 'grn:1',
      provenance: 'manual',
      createdAt: '2026-11-08',
    }]
    data.goodsReceiptLines = [{
      id: 'grnl-1',
      goodsReceiptId: 'grn-1',
      purchaseOrderLineId: 'pol-1',
      productId: 'p1',
      variantId: 'v1',
      receivedQty: 80,
      damagedQty: 20,
      unitCostMinor: rupeesToMinor(1000),
      allocatedLandedCostMinor: 0,
      landedUnitCostMinor: rupeesToMinor(1000),
    }]
    data.purchaseReturns = [{
      id: 'pr-1',
      supplierId: 'sup-1',
      goodsReceiptId: 'grn-1',
      productId: 'p1',
      variantId: 'v1',
      locationId: 'loc-1',
      quantity: 5,
      unitCostMinor: rupeesToMinor(1000),
      totalCreditMinor: rupeesToMinor(5000),
      reason: 'Defective',
      returnDate: '2026-11-12',
      createdAt: '2026-11-12',
    }]
    data.supplierBills = [{
      id: 'bill-1',
      supplierId: 'sup-1',
      billNumber: 'B-001',
      issueDate: '2026-11-08',
      dueDate: '2026-12-20',
      amountMinor: rupeesToMinor(80000),
      currency: 'PKR',
      status: 'unpaid',
      provenance: 'manual',
      createdAt: '2026-11-08',
      updatedAt: '2026-11-08',
    }]

    const result = calculateShopAnalytics(data, { preset: '90d' })
    const sup = result.suppliers.rows[0]!

    expect(sup.fillRatePercent).toBe(80)
    expect(sup.damagedRatePercent).toBe(20)
    expect(sup.onTimeDeliveryRatePercent).toBe(100)
    expect(sup.averageLeadTimeDays).toBe(7)
    expect(sup.returnedUnits).toBe(5)
    expect(sup.returnCreditMinor).toBe(rupeesToMinor(5000))
    expect(sup.openPayableMinor).toBe(rupeesToMinor(80000))
  })

  it('anchors relative windows (7d/30d/90d) to max(today local date, latest completed order date) even with an older demo snapshotDate', () => {
    const data = emptyData()
    data.businessProfiles[0]!.snapshotDate = '2026-12-17' // static demo snapshot date
    data.products = [makeProduct({ id: 'p1', sku: 'SH-1', name: 'Shirt', sellingPriceMinor: rupeesToMinor(2000), purchaseCostMinor: rupeesToMinor(1000) })]
    data.orders = [
      makeOrder({ id: 'o-demo', orderDate: '2026-12-16', grossTotalMinor: rupeesToMinor(2000) }),
      makeOrder({ id: 'o-live-today', orderDate: '2026-12-19', grossTotalMinor: rupeesToMinor(4000) }),
    ]
    data.orderItems = [
      makeItem({ id: 'i-demo', orderId: 'o-demo', productId: 'p1', quantity: 1, unitPriceMinor: rupeesToMinor(2000) }),
      makeItem({ id: 'i-live', orderId: 'o-live-today', productId: 'p1', quantity: 2, unitPriceMinor: rupeesToMinor(2000) }),
    ]
    data.saleReturns = [{
      id: 'sr-live',
      originalOrderId: 'o-live-today',
      originalOrderItemId: 'i-live',
      variantId: 'p1',
      locationId: 'unassigned',
      quantity: 1,
      reason: 'Size swap',
      status: 'refunded',
      inspectionResult: 'sellable',
      refundAmountMinor: rupeesToMinor(2000),
      createdAt: '2026-12-19T12:00:00Z',
    }]

    const now = new Date(2026, 11, 19, 12, 0, 0) // local 2026-12-19
    expect(resolveAnalyticsWindow(data, { preset: '7d' }, now).endDate).toBe('2026-12-19')
    expect(resolveAnalyticsWindow(data, { preset: '30d' }, now).endDate).toBe('2026-12-19')
    expect(resolveAnalyticsWindow(data, { preset: '90d' }, now).endDate).toBe('2026-12-19')

    // Draft/cancelled orders dated in the future must NOT push the anchor forward
    data.orders.push(makeOrder({ id: 'o-future-draft', orderDate: '2027-02-01', status: 'draft' }))
    expect(resolveAnalyticsWindow(data, { preset: '30d' }, now).endDate).toBe('2026-12-19')

    // A completed order newer than today extends the anchor
    data.orders.push(makeOrder({ id: 'o-future-done', orderDate: '2026-12-22', status: 'confirmed' }))
    expect(resolveAnalyticsWindow(data, { preset: '30d' }, now).endDate).toBe('2026-12-22')

    // Full analytics includes both the demo order and today's live order + live return
    const result = calculateShopAnalytics(data, { preset: '30d' })
    expect(result.totals.completedOrderCount).toBe(3)
    expect(result.totals.grossRevenueMinor).toBe(rupeesToMinor(6000))
    expect(result.totals.returnsMinor).toBe(rupeesToMinor(2000))
    expect(result.totals.netSalesMinor).toBe(rupeesToMinor(4000))
  })
})
