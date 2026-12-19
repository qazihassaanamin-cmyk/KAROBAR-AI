import { describe, expect, it } from 'vitest'
import { calculateShopAnalytics, resolveAnalyticsWindow } from '../domain/shopAnalytics'
import { buildShopOverview } from '../domain/shopOverview'
import { createJReferenceData } from '../data/jReferenceData'
import type { SaleReturn } from '../types/data'

const period = { preset: 'custom' as const, customStart: '2026-12-17', customEnd: '2026-12-17' }
function addReturn(data: ReturnType<typeof createJReferenceData>, date: string) {
  const item = data.orderItems[0]
  const ret: SaleReturn = {
    id: 'synthetic-return', originalOrderId: item.orderId, originalOrderItemId: item.id,
    variantId: item.variantId!, locationId: item.locationId!, quantity: 1,
    reason: 'Fictional partial return', status: 'refunded', inspectionResult: 'sellable',
    refundAmountMinor: 180_000, createdAt: date,
  }
  data.saleReturns = [ret]
  data.stockMovements.push({ id: 'synthetic-return-movement', productId: item.productId, variantId: item.variantId, locationId: item.locationId,
    quantity: 1, kind: 'sellable_return', sourceKey: 'sale-return:synthetic-return', occurredAt: date, note: 'Synthetic return', provenance: 'demo' })
}
describe('J. fictional single-workspace regression', () => {
  it('reconciles base sales, variants and historical purchase cost across overview and analytics', () => {
    const data = createJReferenceData()
    const variant = data.productVariants![0]
    variant.purchaseCostMinor = 999_999
    data.products[0].purchaseCostMinor = 999_999
    data.productCostHistory.push({ ...data.productCostHistory[0], id: 'later-cost', effectiveDate: '2026-12-18', purchaseCostMinor: 999_999 })
    const a = calculateShopAnalytics(data, period)
    const o = buildShopOverview(data, period)
    expect(a.totals.netSalesMinor).toBe(1_550_000)
    expect(a.totals.cogsMinor).toBe(720_000)
    expect(o.kpis.netSalesMinor).toBe(a.totals.netSalesMinor)
    expect(o.kpis.cogsMinor).toBe(a.totals.cogsMinor)
  })

  it('filters by exact SKU without borrowing a sibling SKU’s transactions', () => {
    const data = createJReferenceData()
    const a = calculateShopAnalytics(data, { ...period, variantId: 'j-test-kurta-large', productId: data.products[0].id })
    expect(a.totals.netSalesMinor).toBe(0)
    expect(a.products.rows.find((row) => row.entityId === 'j-test-kurta-large')?.grossUnitsSold).toBe(0)
    expect(a.availableFilters.variants.some((row) => row.value === 'j-test-kurta-large')).toBe(true)
  })

  it('makes missing historical cost unavailable rather than manufacturing contribution', () => {
    const data = createJReferenceData()
    data.productCostHistory = data.productCostHistory.map((entry) => ({ ...entry, effectiveDate: '2026-12-18' }))
    const a = calculateShopAnalytics(data, period)
    expect(a.totals.netSalesMinor).toBe(1_550_000)
    expect(a.totals.costCoveragePercent).toBe(0)
    expect(a.totals.contributionMinor).toBeNull()
    expect(a.salesBreakdowns.byChannel[0].contributionMinor).toBeNull()
  })

  it('does not choose arbitrarily between conflicting same-day cost snapshots', () => {
    const data = createJReferenceData()
    data.productCostHistory.push({ ...data.productCostHistory[0], id: 'another-same-day-cost', purchaseCostMinor: 1 })
    expect(calculateShopAnalytics(data, period).totals.contributionMinor).toBeNull()
  })

  it('uses the actual partial refund once and reverses only the sellable cost', () => {
    const data = createJReferenceData()
    addReturn(data, '2026-12-17T10:00:00Z')
    const a = calculateShopAnalytics(data, period)
    const o = buildShopOverview(data, period)
    expect(a.totals.returnsMinor).toBe(180_000)
    expect(a.totals.netSalesMinor).toBe(1_370_000)
    expect(a.totals.cogsMinor).toBe(600_000)
    expect(o.kpis.returnsMinor).toBe(180_000)
    expect(o.kpis.netSalesMinor).toBe(a.totals.netSalesMinor)
    expect(o.kpis.cogsMinor).toBe(a.totals.cogsMinor)
    expect(a.salesBreakdowns.byChannel[0].returnIds).toContain('synthetic-return')
  })

  it('does not hide a refund-only reporting period behind a zero sales total', () => {
    const data = createJReferenceData()
    addReturn(data, '2026-12-18T10:00:00Z')
    const window = { preset: 'custom' as const, customStart: '2026-12-18', customEnd: '2026-12-18' }
    const a = calculateShopAnalytics(data, window)
    expect(a.totals.netSalesMinor).toBe(-180_000)
    expect(a.totals.cogsMinor).toBe(-120_000)
    expect(a.salesBreakdowns.byProduct.reduce((sum, row) => sum + row.netSalesMinor, 0)).toBe(a.totals.netSalesMinor)
    expect(buildShopOverview(data, window).kpis.netSalesMinor).toBe(-180_000)
  })

  it('resolves all supported sales date presets on a deterministic date', () => {
    const data = createJReferenceData()
    const now = new Date(2026, 11, 20, 12)
    const expected = { today: ['2026-12-20', '2026-12-20'], yesterday: ['2026-12-19', '2026-12-19'], '7d': ['2026-12-14', '2026-12-20'], '30d': ['2026-11-21', '2026-12-20'], '90d': ['2026-09-22', '2026-12-20'], mtd: ['2026-12-01', '2026-12-20'], prev_month: ['2026-11-01', '2026-11-30'], all: ['2026-12-17', '2026-12-20'] } as const
    for (const preset of Object.keys(expected) as Array<keyof typeof expected>) {
      const window = resolveAnalyticsWindow(data, { preset }, now)
      expect([window.startDate, window.endDate]).toEqual(expected[preset])
    }
  })
})
