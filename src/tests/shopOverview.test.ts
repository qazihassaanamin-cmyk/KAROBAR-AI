import { describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { buildWorkspaceFacts } from '../domain/commandCentre'
import { buildShopOverview } from '../domain/shopOverview'
import type { SharedBusinessData } from '../types/data'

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

describe('Shop Overview selectors (Workstream B)', () => {
  it('returns an honest empty state with no fabricated numbers when workspace is empty', () => {
    const overview = buildShopOverview(emptyData(), { preset: '30d', comparePrevious: true })

    expect(overview.hasBusiness).toBe(false)
    expect(overview.kpis.netSalesMinor).toBe(0)
    expect(overview.kpis.orderCount).toBe(0)
    expect(overview.kpis.averageOrderValueMinor).toBeNull()
    expect(overview.kpis.grossMarginPercent).toBeNull()
    expect(overview.topByUnits).toEqual([])
    expect(overview.topByRevenue).toEqual([])
    expect(overview.topByContribution).toEqual([])
    expect(overview.channels).toEqual([])
    expect(overview.stockHealth.totalSellableUnits).toBe(0)
  })

  it('calculates real sales, gross profit, separate product rankings, and stock health from shared records', () => {
    const data = createDemoBusinessData()
    data.products[0].category = 'Tops'
    data.products[1].category = 'Bottoms'
    const overview = buildShopOverview(data, { preset: '30d', comparePrevious: true })

    expect(overview.hasBusiness).toBe(true)
    expect(overview.kpis.grossMerchandiseSalesMinor).toBe(1_550_000)
    expect(overview.kpis.netSalesMinor).toBe(1_550_000)
    // 2 shirts * 1,200 + 3 trousers * 1,600 = 7,200 PKR (720,000 minor)
    expect(overview.kpis.cogsMinor).toBe(720_000)
    expect(overview.kpis.grossProfitMinor).toBe(830_000)
    expect(overview.kpis.costCoveragePercent).toBe(100)
    expect(overview.kpis.orderCount).toBe(3)
    expect(overview.kpis.grossUnitsSold).toBe(5)
    expect(overview.kpis.averageOrderValueMinor).toBe(Math.round(1_550_000 / 3))

    // Separate rankings: trousers lead units/revenue, jacket leads unit contribution
    expect(overview.topByUnits[0]?.sku).toBe('TR-BLU')
    expect(overview.topByUnits[0]?.unitsSold).toBe(3)
    expect(overview.topByRevenue[0]?.sku).toBe('TR-BLU')
    expect(overview.highestUnitContribution?.sku).toBe('JK-BLK')
    expect(overview.highestUnitContribution?.unitContributionMinor).toBe(250_000)

    // Channel breakdown from real orders
    expect(overview.channels).toHaveLength(1)
    expect(overview.channels[0]?.channel).toBe('cod')
    expect(overview.channels[0]?.sharePercent).toBe(100)
    expect(overview.categories.map(({ label, netSalesMinor }) => [label, netSalesMinor])).toEqual([
      ['Bottoms', 1_050_000],
      ['Tops', 500_000],
    ])
    expect(overview.availableCategories).toContainEqual({ value: 'all', label: 'All categories' })

    // Stock health: 98 + 57 + 20 = 175 units
    expect(overview.stockHealth.totalSellableUnits).toBe(175)
    expect(overview.stockHealth.lowStockItems).toHaveLength(0)
  })

  it('filters overview sales, product rankings, and inventory to the selected category', () => {
    const data = createDemoBusinessData()
    data.products[0].category = 'Tops'
    data.products[1].category = 'Bottoms'
    data.products[2].category = 'Outerwear'

    const overview = buildShopOverview(data, {
      preset: '30d',
      category: 'Tops',
      comparePrevious: false,
    })

    expect(overview.kpis.netSalesMinor).toBe(500_000)
    expect(overview.kpis.orderCount).toBe(1)
    expect(overview.topByUnits.map((row) => row.sku)).toEqual(['SH-BLK'])
    expect(overview.stockHealth.totalActiveProducts).toBe(1)
    expect(overview.categories).toEqual([
      expect.objectContaining({ category: 'Tops', orderCount: 1, unitsSold: 2, netSalesMinor: 500_000, sharePercent: 100 }),
    ])
  })

  it('tracks sellable returns and damaged write-offs separately and respects product/date filters', () => {
    const data = createDemoBusinessData()
    data.stockMovements.push(
      {
        id: 'ret-1',
        productId: 'product-sh-blk',
        quantity: 1,
        kind: 'sellable_return',
        sourceKey: 'ret-1',
        occurredAt: '2026-12-17T10:00:00.000Z',
        note: 'Sellable return',
        provenance: 'manual',
      },
      {
        id: 'dmg-1',
        productId: 'product-sh-blk',
        quantity: 1,
        kind: 'damaged_return',
        sourceKey: 'dmg-1',
        occurredAt: '2026-12-17T11:00:00.000Z',
        note: 'Damaged unit',
        provenance: 'manual',
      },
    )
    data.products[0].physicalStock = 8

    const shirtOnly = buildShopOverview(data, {
      preset: 'today',
      productId: 'product-sh-blk',
      comparePrevious: false,
    })

    expect(shirtOnly.kpis.orderCount).toBe(1)
    expect(shirtOnly.kpis.grossUnitsSold).toBe(2)
    expect(shirtOnly.kpis.returnedUnits).toBe(1)
    expect(shirtOnly.kpis.netUnitsSold).toBe(1)
    expect(shirtOnly.kpis.returnsMinor).toBe(250_000)
    expect(shirtOnly.kpis.netSalesMinor).toBe(250_000)
    expect(shirtOnly.kpis.damagedWriteOffMinor).toBe(120_000)
    expect(shirtOnly.stockHealth.lowStockItems.some((item) => item.sku === 'SH-BLK')).toBe(true)
  })

  it('computes period comparison deltas when prior-window orders exist', () => {
    const data = createDemoBusinessData()
    data.orders.push({
      id: 'O-099',
      customerId: 'customer-ahsan-demo',
      orderDate: '2026-12-10',
      status: 'confirmed',
      fulfilmentStatus: 'dispatched',
      channel: 'cod',
      staffId: undefined,
      paymentMethod: 'cod',
      currency: 'PKR',
      discountMinor: 0,
      shippingMinor: 0,
      grossTotalMinor: 500_000,
      tenderTotalMinor: 500_000,
      changeDueMinor: 0,
      expectedCourierFeeMinor: 25_000,
      expectedNetSettlementMinor: 475_000,
      provenance: 'demo',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    })
    data.orderItems.push({
      id: 'item-o099',
      orderId: 'O-099',
      productId: 'product-sh-blk',
      quantity: 2,
      unitPriceMinor: 250_000,
      discountMinor: 0,
      lineTotalMinor: 500_000,
    })

    const overview = buildShopOverview(data, { preset: '7d', comparePrevious: true })
    expect(overview.kpis.netSalesMinor).toBe(1_550_000)
    expect(overview.previousKpis?.netSalesMinor).toBe(500_000)
    expect(overview.deltas?.netSales.changePercent).toBeCloseTo(210, 1)
  })

  it('reports actual source document status in workspace facts instead of stale not-implemented text', () => {
    const data = createDemoBusinessData()
    const facts = buildWorkspaceFacts(data, 'What is the margin on my products?')
    const receiptFact = facts.facts.find((fact) => fact.label === 'Receipt verification queue')
    expect(receiptFact?.value).toBe('No source documents uploaded yet.')
  })
})
