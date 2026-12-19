import { orderChannel } from './orderChannels'
import { buildReceivablesAging, customerOutstanding, supplierOutstanding } from './khata'
import { resolveSaleCost } from './historicalCosts'
import { calculateLineTotal } from './sales'
import { type DateRangePreset, type ResolvedDateWindow } from './shopOverview'
import type {
  Order,
  OrderItem,
  Product,
  ProductVariant,
  ProductCostHistory,
  SaleReturn,
  SharedBusinessData,
  StockBalance,
} from '../types/data'

export type AnalyticsDatePreset = DateRangePreset | '90d'

export interface ShopAnalyticsFilter {
  preset: AnalyticsDatePreset
  customStart?: string
  customEnd?: string
  channel?: string
  locationId?: string
  staffId?: string
  category?: string
  productId?: string
  variantId?: string
}

export interface RfmConfig {
  periodDays: number
  recencyVipMaxDays: number
  recencyActiveMaxDays: number
  recencyAtRiskMinDays: number
  vipMinOrders: number
  minRepeatOrders: number
  vipMinSpendMinor: number
  loyalMinSpendMinor: number
  atRiskMinHistoricalOrders: number
  newCustomerMaxDaysSinceFirstOrder: number
}

export const DEFAULT_RFM_CONFIG: RfmConfig = {
  periodDays: 90,
  recencyVipMaxDays: 15,
  recencyActiveMaxDays: 30,
  recencyAtRiskMinDays: 45,
  vipMinOrders: 4,
  minRepeatOrders: 2,
  vipMinSpendMinor: 4_000_000, // PKR 40,000
  loyalMinSpendMinor: 1_500_000, // PKR 15,000
  atRiskMinHistoricalOrders: 2,
  newCustomerMaxDaysSinceFirstOrder: 30,
}

export type RfmSegmentId =
  | 'champions_vip'
  | 'loyal'
  | 'potential_loyalist'
  | 'new'
  | 'at_risk'
  | 'dormant'
  | 'insufficient_history'

export const RFM_SEGMENT_LABELS: Record<RfmSegmentId, string> = {
  champions_vip: 'Champions / VIP',
  loyal: 'Loyal',
  potential_loyalist: 'Potential Loyalists',
  new: 'New',
  at_risk: 'At Risk',
  dormant: 'Dormant',
  insufficient_history: 'Insufficient History',
}

export interface CustomerRfmRow {
  customerId: string
  displayName: string
  phone?: string
  segment: RfmSegmentId
  segmentLabel: string
  reason: string
  formula: string
  lastOrderDate: string | null
  recencyDays: number | null
  ordersInPeriod: number
  lifetimeOrders: number
  priorOrdersBeforePeriod: number
  grossSpendInPeriodMinor: number
  discountsInPeriodMinor: number
  returnsInPeriodMinor: number
  netSpendInPeriodMinor: number
  averageOrderValueMinor: number | null
  recencyScore: number | null
  frequencyScore: number | null
  monetaryScore: number | null
  rfmCode: string
  /** Strictly separate financial balance from marketing segment. */
  balanceOutstandingMinor: number
  overdueBalanceMinor: number
  isNewInPeriod: boolean
  isRepeatInPeriod: boolean
  orderIds: string[]
  returnIds: string[]
}

export interface CustomerRfmSummary {
  window: ResolvedDateWindow
  config: RfmConfig
  formula: string
  rows: CustomerRfmRow[]
  segmentCounts: Array<{ segment: RfmSegmentId; label: string; count: number; netSpendMinor: number }>
  activeBuyersCount: number
  newBuyersCount: number
  returningBuyersCount: number
  repeatBuyersCount: number
  repeatPurchaseRatePercent: number | null
  averageOrderValueMinor: number | null
  /** Walk-in/guest POS orders without a customer profile are reported separately rather than inventing fake customers. */
  unassignedOrderCount: number
  unassignedNetSalesMinor: number
  excludedOrderCount: number
  dataNote: string
}

export interface ProductSegmentConfig {
  abcABandPercent: number
  abcBBandPercent: number
  xyzMinComparableWeeks: number
  xyzXMaxCv: number
  xyzYMaxCv: number
  fastMovingMinUnitsPerWeek: number
  slowMovingMaxUnitsPerWeek: number
  highReturnRateMinPercent: number
  highReturnMinSoldUnits: number
  lowMarginMaxPercent: number
  agedStockMinDays: number
  stockoutLeadTimeDays: number
  stockoutSafetyBufferDays: number
}

export const DEFAULT_PRODUCT_SEGMENT_CONFIG: ProductSegmentConfig = {
  abcABandPercent: 80,
  abcBBandPercent: 95,
  xyzMinComparableWeeks: 4,
  xyzXMaxCv: 0.5,
  xyzYMaxCv: 1.0,
  fastMovingMinUnitsPerWeek: 5,
  slowMovingMaxUnitsPerWeek: 1,
  highReturnRateMinPercent: 10,
  highReturnMinSoldUnits: 2,
  lowMarginMaxPercent: 20,
  agedStockMinDays: 60,
  stockoutLeadTimeDays: 7,
  stockoutSafetyBufferDays: 7,
}

export type AbcClass = 'A' | 'B' | 'C' | 'no_sales' | 'unavailable'
export type XyzClass = 'X' | 'Y' | 'Z' | 'no_demand' | 'insufficient_history'
export type VelocityClass = 'fast_moving' | 'steady' | 'slow_moving' | 'no_sales'

export interface ProductAnalyticsRow {
  entityId: string
  productId: string
  variantId?: string
  sku: string
  productName: string
  variantName: string
  category: string
  active: boolean
  isLegacyFallback: boolean
  grossUnitsSold: number
  returnedUnits: number
  netUnitsSold: number
  grossRevenueMinor: number
  discountsMinor: number
  returnsMinor: number
  netRevenueMinor: number
  cogsMinor: number
  variableOtherMinor: number
  allocatedCourierMinor: number
  totalCostMinor: number
  contributionMinor: number | null
  grossMarginPercent: number | null
  contributionMarginPercent: number | null
  hasCompleteCostData: boolean
  unitCostMinor: number | null
  sellingPriceMinor: number
  onHand: number
  reserved: number
  available: number
  incoming: number
  damagedQuarantined: number
  returnedAwaitingInspection: number
  reorderLevel: number
  sellableStockValueMinor: number | null
  totalOnHandValueMinor: number | null
  quarantinedStockValueMinor: number | null
  unitsPerDay: number
  unitsPerWeek: number
  sellThroughPercent: number | null
  daysOfInventoryRemaining: number | null
  returnRatePercent: number | null
  lastReceivedDate: string | null
  lastSoldDate: string | null
  stockAgeDays: number | null
  daysSinceLastSale: number | null
  abcRevenueClass: AbcClass
  abcRevenueCumulativePercent: number | null
  abcContributionClass: AbcClass
  abcContributionCumulativePercent: number | null
  xyzClass: XyzClass
  xyzCv: number | null
  xyzWeeklyUnits: number[]
  xyzReason: string
  velocityClass: VelocityClass
  isHighReturn: boolean
  isLowMargin: boolean | null
  isAgedStock: boolean | null
  isDeadStock: boolean
  isStockoutRisk: boolean
  stockoutRiskReason: string | null
  orderIds: string[]
  returnIds: string[]
  movementIds: string[]
  receiptIds: string[]
}

export interface SegmentDefinitionSummary {
  id: string
  title: string
  formula: string
  periodLabel: string
  basisLabel: string
  count: number
}

export interface ProductSegmentationSummary {
  window: ResolvedDateWindow
  config: ProductSegmentConfig
  comparableWeeks: number
  xyzStatus: 'ready' | 'insufficient_history'
  xyzStatusMessage: string
  rows: ProductAnalyticsRow[]
  abcByRevenue: ProductAnalyticsRow[]
  abcByContribution: ProductAnalyticsRow[]
  xyzRows: ProductAnalyticsRow[]
  fastMoving: ProductAnalyticsRow[]
  slowMoving: ProductAnalyticsRow[]
  highReturn: ProductAnalyticsRow[]
  lowMargin: ProductAnalyticsRow[]
  agedStock: ProductAnalyticsRow[]
  deadStock: ProductAnalyticsRow[]
  stockoutRisk: ProductAnalyticsRow[]
  definitions: SegmentDefinitionSummary[]
  totals: {
    sellableStockValueMinor: number
    totalOnHandValueMinor: number
    quarantinedStockValueMinor: number
    sellableUnits: number
    reservedUnits: number
    quarantinedUnits: number
    deadStockValueMinor: number
    costMissingCount: number
  }
}

export interface SalesBreakdownRow {
  key: string
  label: string
  sublabel?: string
  orderCount: number
  grossUnitsSold: number
  returnedUnits: number
  netUnitsSold: number
  grossRevenueMinor: number
  discountsMinor: number
  returnsMinor: number
  netSalesMinor: number
  contributionMinor: number | null
  sharePercent: number
  averageOrderValueMinor: number | null
  orderIds: string[]
  returnIds: string[]
}

export interface SalesBreakdowns {
  byChannel: SalesBreakdownRow[]
  byLocation: SalesBreakdownRow[]
  byStaff: SalesBreakdownRow[]
  byCategory: SalesBreakdownRow[]
  byProduct: SalesBreakdownRow[]
  bySku: SalesBreakdownRow[]
}

export interface SupplierPerformanceRow {
  supplierId: string
  name: string
  purchaseOrderCount: number
  goodsReceiptCount: number
  orderedUnits: number
  receivedGoodUnits: number
  damagedUnits: number
  returnedUnits: number
  returnCreditMinor: number
  fillRatePercent: number | null
  damagedRatePercent: number | null
  onTimeDeliveryRatePercent: number | null
  onTimeSampleCount: number
  averageLeadTimeDays: number | null
  leadTimeSampleCount: number
  totalBilledMinor: number
  openPayableMinor: number
  purchaseOrderIds: string[]
  goodsReceiptIds: string[]
  purchaseReturnIds: string[]
}

export interface ShopAnalyticsResult {
  hasBusiness: boolean
  businessName: string
  snapshotDate: string
  window: ResolvedDateWindow
  totals: {
    completedOrderCount: number
    excludedOrderCount: number
    grossUnitsSold: number
    returnedUnits: number
    netUnitsSold: number
    grossRevenueMinor: number
    discountsMinor: number
    returnsMinor: number
    netSalesMinor: number
    cogsMinor: number
    variableCostMinor: number
    contributionMinor: number | null
    averageOrderValueMinor: number | null
    sellThroughPercent: number | null
    activeBuyersCount: number
    newBuyersCount: number
    returningBuyersCount: number
    repeatPurchaseRatePercent: number | null
    costCoveragePercent: number | null
  }
  salesBreakdowns: SalesBreakdowns
  rfm: CustomerRfmSummary
  products: ProductSegmentationSummary
  suppliers: {
    formulaNote: string
    rows: SupplierPerformanceRow[]
  }
  availableFilters: {
    channels: Array<{ value: string; label: string }>
    locations: Array<{ value: string; label: string }>
    staff: Array<{ value: string; label: string }>
    categories: Array<{ value: string; label: string }>
    products: Array<{ value: string; label: string }>
    variants: Array<{ value: string; label: string; productId?: string }>
  }
}

const CHANNEL_LABELS: Record<string, string> = {
  pos: 'In-store POS',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  website: 'Website',
  marketplace: 'Marketplace',
  cod: 'COD Courier',
  wholesale: 'Wholesale',
}

function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return isoDate.slice(0, 10)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function diffDays(earlierIso: string, laterIso: string): number {
  const a = new Date(`${earlierIso.slice(0, 10)}T00:00:00Z`)
  const b = new Date(`${laterIso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0
  return Math.floor((b.getTime() - a.getTime()) / 86_400_000)
}

function diffDaysInclusive(startDate: string, endDate: string): number {
  return Math.max(1, diffDays(startDate, endDate) + 1)
}

function inDateRange(dateText: string, startDate: string, endDate: string): boolean {
  const day = dateText.slice(0, 10)
  return day >= startDate && day <= endDate
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function categoryForProduct(product: Product | undefined): string {
  return product?.category?.trim() || 'uncategorized'
}

function labelForCategory(category: string): string {
  return category === 'uncategorized' ? 'Uncategorized' : category
}

function labelForChannel(channel: string): string {
  return channel === 'unassigned' ? 'Not set' : CHANNEL_LABELS[channel] ?? channel.toUpperCase()
}

export function isCompletedOrder(order: Order): boolean {
  return (
    order.status === 'confirmed'
    && order.fulfilmentStatus !== 'cancelled'
    && order.fulfilmentStatus !== 'failed'
  )
}

function localTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function resolveLiveAnchorDate(data: SharedBusinessData, now: Date = new Date()): string {
  const today = localTodayIso(now)
  const completedOrderDates = data.orders
    .filter(isCompletedOrder)
    .map((order) => order.orderDate.slice(0, 10))
    .filter(Boolean)
    .sort()
  const latestCompleted = completedOrderDates[completedOrderDates.length - 1]
  return latestCompleted && latestCompleted > today ? latestCompleted : today
}

export function resolveAnalyticsWindow(
  data: SharedBusinessData,
  filter: Pick<ShopAnalyticsFilter, 'preset' | 'customStart' | 'customEnd'>,
  now: Date = new Date(),
): ResolvedDateWindow {
  const effectiveAnchor = resolveLiveAnchorDate(data, now)
  const allOrderDates = data.orders.map((order) => order.orderDate.slice(0, 10)).filter(Boolean).sort()
  const earliest = allOrderDates[0] ?? effectiveAnchor

  let startDate = effectiveAnchor
  let endDate = effectiveAnchor
  let label = 'Last 90 days'

  if (filter.preset === 'today') {
    startDate = effectiveAnchor
    endDate = effectiveAnchor
    label = `Today (${effectiveAnchor})`
  } else if (filter.preset === 'yesterday') {
    startDate = addDaysIso(effectiveAnchor, -1)
    endDate = startDate
    label = `Previous day (${startDate})`
  } else if (filter.preset === '7d') {
    startDate = addDaysIso(effectiveAnchor, -6)
    endDate = effectiveAnchor
    label = 'Last 7 days'
  } else if (filter.preset === '30d') {
    startDate = addDaysIso(effectiveAnchor, -29)
    endDate = effectiveAnchor
    label = 'Last 30 days'
  } else if (filter.preset === '90d') {
    startDate = addDaysIso(effectiveAnchor, -89)
    endDate = effectiveAnchor
    label = 'Last 90 days'
  } else if (filter.preset === 'mtd') {
    startDate = `${effectiveAnchor.slice(0, 7)}-01`
    endDate = effectiveAnchor
    label = 'Month to date'
  } else if (filter.preset === 'prev_month') {
    const anchorDate = new Date(`${effectiveAnchor}T00:00:00Z`)
    const firstOfThisMonth = new Date(Date.UTC(anchorDate.getUTCFullYear(), anchorDate.getUTCMonth(), 1))
    const lastOfPrevMonth = new Date(firstOfThisMonth.getTime() - 86_400_000)
    const firstOfPrevMonth = new Date(Date.UTC(lastOfPrevMonth.getUTCFullYear(), lastOfPrevMonth.getUTCMonth(), 1))
    startDate = firstOfPrevMonth.toISOString().slice(0, 10)
    endDate = lastOfPrevMonth.toISOString().slice(0, 10)
    label = 'Previous month'
  } else if (filter.preset === 'all') {
    startDate = earliest < effectiveAnchor ? earliest : effectiveAnchor
    endDate = effectiveAnchor
    label = 'All recorded history'
  } else if (filter.preset === 'custom') {
    const rawStart = filter.customStart || effectiveAnchor
    const rawEnd = filter.customEnd || rawStart
    startDate = rawStart <= rawEnd ? rawStart : rawEnd
    endDate = rawStart <= rawEnd ? rawEnd : rawStart
    label = `${startDate} to ${endDate}`
  }

  const dayCount = diffDaysInclusive(startDate, endDate)
  const previousEndDate = addDaysIso(startDate, -1)
  const previousStartDate = addDaysIso(previousEndDate, -(dayCount - 1))

  return {
    startDate,
    endDate,
    dayCount,
    label,
    previousStartDate,
    previousEndDate,
  }
}

interface AllocatedLine {
  order: Order
  item: OrderItem
  product?: Product
  variant?: ProductVariant
  entityId: string
  sku: string
  category: string
  locationId: string
  staffId: string
  grossRevenueMinor: number
  lineDiscountMinor: number
  allocatedOrderDiscountMinor: number
  netRevenueBeforeReturnsMinor: number
  unitPurchaseCostMinor: number
  hasCostData: boolean
  cogsMinor: number
  variableOtherMinor: number
  allocatedCourierMinor: number
}

function allocateOrderLines(
  order: Order,
  allItems: OrderItem[],
  courierActualByOrder: Map<string, number>,
  productsById: Map<string, Product>,
  variantsById: Map<string, ProductVariant>,
  costHistory: ProductCostHistory[],
): AllocatedLine[] {
  if (!allItems.length) return []
  const subtotals = allItems.map((item) => calculateLineTotal(item.unitPriceMinor, item.quantity, item.discountMinor))
  const orderSubtotal = subtotals.reduce((sum, value) => sum + value, 0)
  const orderCourierCost = courierActualByOrder.get(order.id) ?? order.expectedCourierFeeMinor ?? 0

  let remainingOrderDiscount = Math.max(0, order.discountMinor)
  let remainingCourier = Math.max(0, orderCourierCost)

  return allItems.map((item, idx) => {
    const isLast = idx === allItems.length - 1
    const lineSubtotal = subtotals[idx]
    const share = orderSubtotal > 0 ? lineSubtotal / orderSubtotal : 1 / allItems.length

    const allocatedOrderDiscountMinor = isLast
      ? remainingOrderDiscount
      : Math.min(remainingOrderDiscount, Math.round(order.discountMinor * share))
    remainingOrderDiscount = Math.max(0, remainingOrderDiscount - allocatedOrderDiscountMinor)

    const allocatedCourierMinor = isLast
      ? remainingCourier
      : Math.min(remainingCourier, Math.round(orderCourierCost * share))
    remainingCourier = Math.max(0, remainingCourier - allocatedCourierMinor)

    const product = productsById.get(item.productId)
    const variant = item.variantId ? variantsById.get(item.variantId) : undefined
    const entityId = variant?.id ?? item.productId
    const sku = item.sku ?? variant?.sku ?? product?.sku ?? item.productId
    const category = categoryForProduct(product)
    const locationId = item.locationId || 'unassigned'
    const staffId = order.staffId || 'unassigned'

    const cost = resolveSaleCost(product, variant, costHistory, order.orderDate)
    const unitPurchase = cost.purchaseCostMinor
    const hasCostData = unitPurchase > 0
    const unitPackaging = cost.packagingCostMinor
    const unitOther = cost.otherVariableCostMinor
    const deliveryIncludesCourier = product?.deliveryIncludesCourier ?? false
    const unitDelivery = deliveryIncludesCourier ? 0 : cost.deliveryCostMinor
    const landed = cost.landedCost
    const extraLanded = (landed?.importCostMinor ?? 0)
      + (landed?.inboundTransportMinor ?? 0)
      + (landed?.storageCostMinor ?? 0)
      + (landed?.outboundShippingMinor ?? 0)
      + (landed?.paymentProcessingFeeMinor ?? 0)
      + (landed?.codFeeMinor ?? 0)
      + (landed?.promotionCostMinor ?? 0)
      + (landed?.otherLandedCostMinor ?? 0)

    const grossRevenueMinor = item.unitPriceMinor * item.quantity
    const netRevenueBeforeReturnsMinor = Math.max(0, lineSubtotal - allocatedOrderDiscountMinor)
    const variableOtherMinor = (unitPackaging + unitOther + extraLanded) * item.quantity
      + (allocatedCourierMinor > 0 ? 0 : unitDelivery * item.quantity)

    return {
      order,
      item,
      product,
      variant,
      entityId,
      sku,
      category,
      locationId,
      staffId,
      grossRevenueMinor,
      lineDiscountMinor: item.discountMinor,
      allocatedOrderDiscountMinor,
      netRevenueBeforeReturnsMinor,
      unitPurchaseCostMinor: unitPurchase,
      hasCostData,
      cogsMinor: unitPurchase * item.quantity,
      variableOtherMinor,
      allocatedCourierMinor,
    }
  })
}

function lineMatchesFilter(line: AllocatedLine, filter: ShopAnalyticsFilter): boolean {
  if (filter.channel && filter.channel !== 'all' && orderChannel(line.order) !== filter.channel) return false
  if (filter.locationId && filter.locationId !== 'all' && line.locationId !== filter.locationId) return false
  if (filter.staffId && filter.staffId !== 'all' && line.staffId !== filter.staffId) return false
  if (filter.category && filter.category !== 'all' && line.category !== filter.category) return false
  if (filter.productId && filter.productId !== 'all' && line.item.productId !== filter.productId) return false
  if (filter.variantId && filter.variantId !== 'all' && line.entityId !== filter.variantId) return false
  return true
}

function indexSaleReturnsBySource(saleReturns: SaleReturn[]): Set<string> {
  const keys = new Set<string>()
  for (const ret of saleReturns) {
    keys.add(`sale-return:${ret.id}`)
  }
  return keys
}

function buildCourierActualMap(data: SharedBusinessData): Map<string, number> {
  const map = new Map<string, number>()
  for (const line of data.courierSettlementLines) {
    if (line.orderId && typeof line.actualCourierFeeMinor === 'number') {
      map.set(line.orderId, (map.get(line.orderId) ?? 0) + line.actualCourierFeeMinor)
    }
  }
  return map
}

function buildItemsByOrderMap(orderItems: OrderItem[]): Map<string, OrderItem[]> {
  const map = new Map<string, OrderItem[]>()
  for (const item of orderItems) {
    const list = map.get(item.orderId) ?? []
    list.push(item)
    map.set(item.orderId, list)
  }
  return map
}

function computeOverdueByCustomer(data: SharedBusinessData, asOfDate: string): Map<string, number> {
  const aging = buildReceivablesAging(data, asOfDate)
  const invoiceCustomerMap = new Map<string, string>()
  for (const invoice of data.invoices) {
    if (invoice.customerId) invoiceCustomerMap.set(invoice.id, invoice.customerId)
  }
  const overdueByCustomer = new Map<string, number>()
  const overdueBuckets = ['0_7', '8_15', '16_30', '30_plus'] as const
  for (const bucketKey of overdueBuckets) {
    for (const row of aging.buckets[bucketKey].rows) {
      let customerId: string | undefined
      if (row.targetId.startsWith('customer-opening-')) {
        customerId = row.targetId.slice('customer-opening-'.length)
      } else {
        customerId = invoiceCustomerMap.get(row.targetId)
      }
      if (!customerId) continue
      overdueByCustomer.set(customerId, (overdueByCustomer.get(customerId) ?? 0) + row.outstandingMinor)
    }
  }
  return overdueByCustomer
}

function classifyRfmSegment(
  metrics: {
    lifetimeOrders: number
    priorOrdersBeforePeriod: number
    ordersInPeriod: number
    recencyDays: number | null
    netSpendInPeriodMinor: number
    hasPositiveNetOrderInPeriod: boolean
  },
  config: RfmConfig,
): { segment: RfmSegmentId; reason: string } {
  if (
    metrics.lifetimeOrders === 0
    || (metrics.ordersInPeriod === 0 && metrics.lifetimeOrders < config.atRiskMinHistoricalOrders)
    || (metrics.ordersInPeriod > 0 && !metrics.hasPositiveNetOrderInPeriod && metrics.priorOrdersBeforePeriod === 0)
  ) {
    const reason = metrics.lifetimeOrders === 0
      ? 'No completed purchases recorded yet.'
      : `Only ${metrics.lifetimeOrders} historical completed order(s); below minimum history (${config.atRiskMinHistoricalOrders}) to classify as At Risk or Dormant.`
    return { segment: 'insufficient_history', reason }
  }

  const recency = metrics.recencyDays ?? Number.POSITIVE_INFINITY

  if (
    metrics.ordersInPeriod >= config.vipMinOrders
    && metrics.netSpendInPeriodMinor >= config.vipMinSpendMinor
    && recency <= config.recencyVipMaxDays
  ) {
    return {
      segment: 'champions_vip',
      reason: `Bought ${recency}d ago (≤${config.recencyVipMaxDays}d), ${metrics.ordersInPeriod} orders (≥${config.vipMinOrders}), net spend ≥ threshold.`,
    }
  }

  if (
    metrics.ordersInPeriod >= config.minRepeatOrders
    && recency <= config.recencyActiveMaxDays
    && metrics.netSpendInPeriodMinor >= config.loyalMinSpendMinor
  ) {
    return {
      segment: 'loyal',
      reason: `Repeat buyer (${metrics.ordersInPeriod} orders in window), bought ${recency}d ago (≤${config.recencyActiveMaxDays}d), strong net spend.`,
    }
  }

  if (
    metrics.ordersInPeriod === 1
    && metrics.priorOrdersBeforePeriod === 0
    && recency <= config.newCustomerMaxDaysSinceFirstOrder
  ) {
    return {
      segment: 'new',
      reason: `First completed purchase recorded ${recency}d ago (≤${config.newCustomerMaxDaysSinceFirstOrder}d) inside the selected window.`,
    }
  }

  if (
    (metrics.ordersInPeriod >= config.minRepeatOrders && recency < config.recencyAtRiskMinDays)
    || (metrics.ordersInPeriod === 1 && recency <= config.recencyActiveMaxDays)
  ) {
    return {
      segment: 'potential_loyalist',
      reason: `Active recent buyer (${recency}d ago, ${metrics.ordersInPeriod} order(s) in window) below VIP/Loyal thresholds.`,
    }
  }

  if (
    recency >= config.recencyAtRiskMinDays
    && recency <= config.periodDays
    && (metrics.ordersInPeriod >= config.minRepeatOrders || metrics.lifetimeOrders >= config.atRiskMinHistoricalOrders)
  ) {
    return {
      segment: 'at_risk',
      reason: `Previously frequent buyer (${metrics.lifetimeOrders} lifetime order(s)) with no purchase in the last ${recency}d (≥${config.recencyAtRiskMinDays}d).`,
    }
  }

  if (metrics.ordersInPeriod === 0 && metrics.lifetimeOrders >= config.atRiskMinHistoricalOrders) {
    return {
      segment: 'dormant',
      reason: `No completed purchase in the ${config.periodDays}d window (last purchase ${recency}d ago; ${metrics.lifetimeOrders} historical orders).`,
    }
  }

  return {
    segment: 'insufficient_history',
    reason: `Limited order history (${metrics.lifetimeOrders} completed order(s), last ${recency}d ago) — not classified as At Risk.`,
  }
}

export function calculateCustomerRfm(
  data: SharedBusinessData,
  window: ResolvedDateWindow,
  config: RfmConfig = DEFAULT_RFM_CONFIG,
  filter: Partial<ShopAnalyticsFilter> = {},
): CustomerRfmSummary {
  const effectiveConfig: RfmConfig = {
    ...config,
    periodDays: Math.max(1, diffDaysInclusive(window.startDate, window.endDate)),
  }
  const productsById = new Map(data.products.map((product) => [product.id, product]))
  const variantsById = new Map((data.productVariants ?? []).map((variant) => [variant.id, variant]))
  const itemsByOrder = buildItemsByOrderMap(data.orderItems)
  const courierActualByOrder = buildCourierActualMap(data)
  const saleReturns = (data.saleReturns ?? []).filter((ret) => ret.status !== 'requested')
  const returnsByOrder = new Map<string, SaleReturn[]>()
  for (const ret of saleReturns) {
    if (ret.createdAt.slice(0, 10) > window.endDate) continue
    const list = returnsByOrder.get(ret.originalOrderId) ?? []
    list.push(ret)
    returnsByOrder.set(ret.originalOrderId, list)
  }

  const overdueByCustomer = computeOverdueByCustomer(data, window.endDate)
  const fullFilter: ShopAnalyticsFilter = { preset: 'custom', customStart: window.startDate, customEnd: window.endDate, ...filter }

  const completedOrdersUpToEnd = data.orders.filter((order) => {
    if (!isCompletedOrder(order)) return false
    return order.orderDate.slice(0, 10) <= window.endDate
  })
  const excludedOrderCount = data.orders.filter((order) =>
    !isCompletedOrder(order) && inDateRange(order.orderDate, window.startDate, window.endDate),
  ).length

  let unassignedOrderCount = 0
  let unassignedNetSalesMinor = 0

  interface CustomerAccum {
    lifetimeOrders: number
    priorOrdersBeforePeriod: number
    ordersInPeriod: number
    lastOrderDate: string | null
    grossSpendMinor: number
    discountsMinor: number
    returnsMinor: number
    netSpendMinor: number
    positiveNetOrders: number
    orderIds: string[]
    returnIds: string[]
  }

  const accumByCustomer = new Map<string, CustomerAccum>()
  const ensure = (customerId: string): CustomerAccum => {
    let existing = accumByCustomer.get(customerId)
    if (!existing) {
      existing = {
        lifetimeOrders: 0,
        priorOrdersBeforePeriod: 0,
        ordersInPeriod: 0,
        lastOrderDate: null,
        grossSpendMinor: 0,
        discountsMinor: 0,
        returnsMinor: 0,
        netSpendMinor: 0,
        positiveNetOrders: 0,
        orderIds: [],
        returnIds: [],
      }
      accumByCustomer.set(customerId, existing)
    }
    return existing
  }

  for (const order of completedOrdersUpToEnd) {
    const allItems = itemsByOrder.get(order.id) ?? []
    const allocatedLines = allocateOrderLines(order, allItems, courierActualByOrder, productsById, variantsById, data.productCostHistory)
    const matchingLines = allocatedLines.filter((line) => lineMatchesFilter(line, fullFilter))

    const hasLineFilter = Boolean(
      (fullFilter.locationId && fullFilter.locationId !== 'all')
      || (fullFilter.category && fullFilter.category !== 'all')
      || (fullFilter.productId && fullFilter.productId !== 'all')
      || (fullFilter.variantId && fullFilter.variantId !== 'all'),
    )
    if (fullFilter.channel && fullFilter.channel !== 'all' && orderChannel(order) !== fullFilter.channel) continue
    if (fullFilter.staffId && fullFilter.staffId !== 'all' && (order.staffId || 'unassigned') !== fullFilter.staffId) continue
    if (hasLineFilter && !matchingLines.length) continue

    const orderDate = order.orderDate.slice(0, 10)
    const inPeriod = orderDate >= window.startDate && orderDate <= window.endDate

    const orderReturns = returnsByOrder.get(order.id) ?? []
    const matchingLineIds = new Set(matchingLines.map((line) => line.item.id))
    const relevantReturns = hasLineFilter
      ? orderReturns.filter((ret) => matchingLineIds.has(ret.originalOrderItemId))
      : orderReturns

    const grossOrder = matchingLines.length
      ? matchingLines.reduce((sum, line) => sum + line.grossRevenueMinor, 0)
      : (hasLineFilter ? 0 : order.grossTotalMinor + order.discountMinor)
    const discountOrder = matchingLines.length
      ? matchingLines.reduce((sum, line) => sum + line.lineDiscountMinor + line.allocatedOrderDiscountMinor, 0)
      : (hasLineFilter ? 0 : order.discountMinor)
    const netBeforeReturns = matchingLines.length
      ? matchingLines.reduce((sum, line) => sum + line.netRevenueBeforeReturnsMinor, 0)
      : Math.max(0, grossOrder - discountOrder)
    const refundOrder = relevantReturns.reduce((sum, ret) => sum + Math.max(0, ret.refundAmountMinor), 0)
    const netOrder = Math.max(0, netBeforeReturns - refundOrder)

    if (!order.customerId) {
      if (inPeriod) {
        unassignedOrderCount += 1
        unassignedNetSalesMinor += netOrder
      }
      continue
    }

    const acc = ensure(order.customerId)
    acc.lifetimeOrders += 1
    if (!acc.lastOrderDate || orderDate > acc.lastOrderDate) acc.lastOrderDate = orderDate
    if (orderDate < window.startDate) {
      acc.priorOrdersBeforePeriod += 1
    } else if (inPeriod) {
      acc.ordersInPeriod += 1
      acc.grossSpendMinor += grossOrder
      acc.discountsMinor += discountOrder
      acc.returnsMinor += refundOrder
      acc.netSpendMinor += netOrder
      if (netOrder > 0) acc.positiveNetOrders += 1
      acc.orderIds.push(order.id)
      for (const ret of relevantReturns) acc.returnIds.push(ret.id)
    }
  }

  const rows: CustomerRfmRow[] = data.customers.map((customer) => {
    const acc = accumByCustomer.get(customer.id) ?? {
      lifetimeOrders: 0,
      priorOrdersBeforePeriod: 0,
      ordersInPeriod: 0,
      lastOrderDate: null,
      grossSpendMinor: 0,
      discountsMinor: 0,
      returnsMinor: 0,
      netSpendMinor: 0,
      positiveNetOrders: 0,
      orderIds: [],
      returnIds: [],
    }
    const recencyDays = acc.lastOrderDate ? Math.max(0, diffDays(acc.lastOrderDate, window.endDate)) : null
    const { segment, reason } = classifyRfmSegment(
      {
        lifetimeOrders: acc.lifetimeOrders,
        priorOrdersBeforePeriod: acc.priorOrdersBeforePeriod,
        ordersInPeriod: acc.ordersInPeriod,
        recencyDays,
        netSpendInPeriodMinor: acc.netSpendMinor,
        hasPositiveNetOrderInPeriod: acc.positiveNetOrders > 0,
      },
      effectiveConfig,
    )

    const recencyScore = recencyDays === null
      ? null
      : recencyDays <= effectiveConfig.recencyVipMaxDays
        ? 5
        : recencyDays <= effectiveConfig.recencyActiveMaxDays
          ? 4
          : recencyDays < effectiveConfig.recencyAtRiskMinDays
            ? 3
            : recencyDays <= effectiveConfig.periodDays
              ? 2
              : 1

    const frequencyScore = acc.lifetimeOrders === 0
      ? null
      : acc.ordersInPeriod >= effectiveConfig.vipMinOrders
        ? 5
        : acc.ordersInPeriod >= Math.max(effectiveConfig.minRepeatOrders + 1, effectiveConfig.vipMinOrders - 1)
          ? 4
          : acc.ordersInPeriod >= effectiveConfig.minRepeatOrders
            ? 3
            : acc.ordersInPeriod === 1
              ? 2
              : 1

    const monetaryScore = acc.lifetimeOrders === 0
      ? null
      : acc.netSpendMinor >= effectiveConfig.vipMinSpendMinor
        ? 5
        : acc.netSpendMinor >= Math.round(effectiveConfig.vipMinSpendMinor * 0.6)
          ? 4
          : acc.netSpendMinor >= effectiveConfig.loyalMinSpendMinor
            ? 3
            : acc.netSpendMinor > 0
              ? 2
              : 1

    const rfmCode = `${recencyScore ?? '—'}-${frequencyScore ?? '—'}-${monetaryScore ?? '—'}`
    const balanceOutstandingMinor = customerOutstanding(data, customer.id)
    const overdueBalanceMinor = overdueByCustomer.get(customer.id) ?? 0
    const isNewInPeriod = acc.ordersInPeriod > 0 && acc.priorOrdersBeforePeriod === 0
    const isRepeatInPeriod = acc.ordersInPeriod >= 2

    return {
      customerId: customer.id,
      displayName: customer.displayName,
      phone: customer.phone,
      segment,
      segmentLabel: RFM_SEGMENT_LABELS[segment],
      reason,
      formula: `R=${recencyDays ?? 'N/A'}d, F=${acc.ordersInPeriod} orders (lifetime ${acc.lifetimeOrders}), M=PKR ${(acc.netSpendMinor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`,
      lastOrderDate: acc.lastOrderDate,
      recencyDays,
      ordersInPeriod: acc.ordersInPeriod,
      lifetimeOrders: acc.lifetimeOrders,
      priorOrdersBeforePeriod: acc.priorOrdersBeforePeriod,
      grossSpendInPeriodMinor: acc.grossSpendMinor,
      discountsInPeriodMinor: acc.discountsMinor,
      returnsInPeriodMinor: acc.returnsMinor,
      netSpendInPeriodMinor: acc.netSpendMinor,
      averageOrderValueMinor: acc.ordersInPeriod > 0 ? Math.round(acc.netSpendMinor / acc.ordersInPeriod) : null,
      recencyScore,
      frequencyScore,
      monetaryScore,
      rfmCode,
      balanceOutstandingMinor,
      overdueBalanceMinor,
      isNewInPeriod,
      isRepeatInPeriod,
      orderIds: acc.orderIds,
      returnIds: acc.returnIds,
    }
  })

  rows.sort((left, right) => right.netSpendInPeriodMinor - left.netSpendInPeriodMinor || left.displayName.localeCompare(right.displayName))

  const segmentOrder: RfmSegmentId[] = [
    'champions_vip',
    'loyal',
    'potential_loyalist',
    'new',
    'at_risk',
    'dormant',
    'insufficient_history',
  ]
  const segmentCounts = segmentOrder.map((segment) => {
    const members = rows.filter((row) => row.segment === segment)
    return {
      segment,
      label: RFM_SEGMENT_LABELS[segment],
      count: members.length,
      netSpendMinor: members.reduce((sum, row) => sum + row.netSpendInPeriodMinor, 0),
    }
  })

  const activeBuyers = rows.filter((row) => row.ordersInPeriod > 0)
  const newBuyersCount = activeBuyers.filter((row) => row.isNewInPeriod).length
  const returningBuyersCount = activeBuyers.length - newBuyersCount
  const repeatBuyersCount = activeBuyers.filter((row) => row.isRepeatInPeriod).length
  const totalCustomerOrders = activeBuyers.reduce((sum, row) => sum + row.ordersInPeriod, 0)
  const totalCustomerNetSpend = activeBuyers.reduce((sum, row) => sum + row.netSpendInPeriodMinor, 0)

  return {
    window,
    config: effectiveConfig,
    formula: `Completed orders only (status=confirmed, excluding cancelled/failed). Net spend = gross − line discounts − allocated order discounts − SaleReturn refunds. Customers with <${effectiveConfig.atRiskMinHistoricalOrders} historical orders and no active order are labelled Insufficient History, never At Risk.`,
    rows,
    segmentCounts,
    activeBuyersCount: activeBuyers.length,
    newBuyersCount,
    returningBuyersCount,
    repeatBuyersCount,
    repeatPurchaseRatePercent: activeBuyers.length > 0 ? round1((repeatBuyersCount / activeBuyers.length) * 100) : null,
    averageOrderValueMinor: totalCustomerOrders > 0 ? Math.round(totalCustomerNetSpend / totalCustomerOrders) : null,
    unassignedOrderCount,
    unassignedNetSalesMinor,
    excludedOrderCount,
    dataNote: 'Customer Khata balance and overdue amounts are shown strictly separately from RFM marketing segments. RFM segments are deterministic prioritization aids, not guarantees of future behaviour.',
  }
}

function assignAbcClasses(
  rows: ProductAnalyticsRow[],
  metricGetter: (row: ProductAnalyticsRow) => number | null,
  aBandPercent: number,
  bBandPercent: number,
): {
  ordered: ProductAnalyticsRow[]
  classes: Map<string, { cls: AbcClass; cumulativePercent: number | null }>
} {
  const positive = rows
    .map((row) => ({ row, value: metricGetter(row) }))
    .filter((entry): entry is { row: ProductAnalyticsRow; value: number } => entry.value !== null && entry.value > 0)
    .sort((left, right) => right.value - left.value || left.row.sku.localeCompare(right.row.sku))

  const totalPositive = positive.reduce((sum, entry) => sum + entry.value, 0)
  const classes = new Map<string, { cls: AbcClass; cumulativePercent: number | null }>()

  let running = 0
  for (const entry of positive) {
    running += entry.value
    const cumulativePercent = totalPositive > 0 ? round1((running / totalPositive) * 100) : 0
    const prevPercent = totalPositive > 0 ? ((running - entry.value) / totalPositive) * 100 : 0
    const cls: AbcClass = prevPercent < aBandPercent
      ? 'A'
      : prevPercent < bBandPercent
        ? 'B'
        : 'C'
    classes.set(entry.row.entityId, { cls, cumulativePercent })
  }

  for (const row of rows) {
    if (classes.has(row.entityId)) continue
    const val = metricGetter(row)
    if (val === null) {
      classes.set(row.entityId, { cls: 'unavailable', cumulativePercent: null })
    } else {
      classes.set(row.entityId, { cls: 'no_sales', cumulativePercent: null })
    }
  }

  const ordered = [
    ...positive.map((entry) => entry.row),
    ...rows.filter((row) => !positive.some((entry) => entry.row.entityId === row.entityId)),
  ]

  return { ordered, classes }
}

function stockForEntity(
  entityId: string,
  productId: string,
  isVariant: boolean,
  variant: ProductVariant | undefined,
  product: Product | undefined,
  balances: StockBalance[],
  locationFilter?: string,
): {
  onHand: number
  reserved: number
  available: number
  incoming: number
  damagedQuarantined: number
  returnedAwaitingInspection: number
} {
  const relevantBalances = balances.filter((bal) => {
    if (isVariant ? bal.variantId !== entityId : bal.productId !== productId) return false
    if (locationFilter && locationFilter !== 'all' && bal.locationId !== locationFilter) return false
    return true
  })

  if (relevantBalances.length > 0) {
    const onHand = relevantBalances.reduce((sum, bal) => sum + bal.onHand, 0)
    const reserved = relevantBalances.reduce((sum, bal) => sum + bal.reserved, 0)
    const incoming = relevantBalances.reduce((sum, bal) => sum + bal.incoming, 0)
    const damagedQuarantined = relevantBalances.reduce((sum, bal) => sum + bal.damagedQuarantined, 0)
    const returnedAwaitingInspection = relevantBalances.reduce((sum, bal) => sum + bal.returnedAwaitingInspection, 0)
    return {
      onHand,
      reserved,
      available: Math.max(0, onHand - reserved),
      incoming,
      damagedQuarantined,
      returnedAwaitingInspection,
    }
  }

  if (locationFilter && locationFilter !== 'all') {
    return { onHand: 0, reserved: 0, available: 0, incoming: 0, damagedQuarantined: 0, returnedAwaitingInspection: 0 }
  }

  const onHand = variant?.physicalStock ?? product?.physicalStock ?? 0
  const reserved = variant?.reservedStock ?? product?.reservedStock ?? 0
  return {
    onHand,
    reserved,
    available: Math.max(0, onHand - reserved),
    incoming: 0,
    damagedQuarantined: 0,
    returnedAwaitingInspection: 0,
  }
}

export function calculateProductSegmentation(
  data: SharedBusinessData,
  window: ResolvedDateWindow,
  config: ProductSegmentConfig = DEFAULT_PRODUCT_SEGMENT_CONFIG,
  filter: Partial<ShopAnalyticsFilter> = {},
): ProductSegmentationSummary {
  const productsById = new Map(data.products.map((product) => [product.id, product]))
  const variants = data.productVariants ?? []
  const variantsById = new Map(variants.map((variant) => [variant.id, variant]))
  const stockBalances = data.stockBalances ?? []
  const itemsByOrder = buildItemsByOrderMap(data.orderItems)
  const courierActualByOrder = buildCourierActualMap(data)
  const saleReturns = (data.saleReturns ?? []).filter((ret) => ret.status !== 'requested')
  const saleReturnSourceKeys = indexSaleReturnsBySource(saleReturns)
  const receiptsById = new Map((data.goodsReceipts ?? []).map((grn) => [grn.id, grn]))
  const fullFilter: ShopAnalyticsFilter = { preset: 'custom', customStart: window.startDate, customEnd: window.endDate, ...filter }

  const useVariants = variants.length > 0
  interface EntityMeta {
    entityId: string
    productId: string
    variantId?: string
    sku: string
    productName: string
    variantName: string
    category: string
    active: boolean
    isLegacyFallback: boolean
    sellingPriceMinor: number
    unitCostMinor: number | null
    reorderLevel: number
    variant?: ProductVariant
    product?: Product
  }

  const entities: EntityMeta[] = useVariants
    ? variants.map((variant) => {
      const product = productsById.get(variant.productId)
      return {
        entityId: variant.id,
        productId: variant.productId,
        variantId: variant.id,
        sku: variant.sku,
        productName: product?.name ?? variant.displayName,
        variantName: variant.displayName,
        category: categoryForProduct(product),
        active: variant.active,
        isLegacyFallback: false,
        sellingPriceMinor: variant.sellingPriceMinor,
        unitCostMinor: variant.purchaseCostMinor > 0 ? variant.purchaseCostMinor : null,
        reorderLevel: variant.reorderLevel,
        variant,
        product,
      }
    })
    : data.products.map((product) => ({
      entityId: product.id,
      productId: product.id,
      variantId: undefined,
      sku: product.sku,
      productName: product.name,
      variantName: 'Default / Legacy',
      category: categoryForProduct(product),
      active: product.active,
      isLegacyFallback: true,
      sellingPriceMinor: product.sellingPriceMinor,
      unitCostMinor: product.purchaseCostMinor > 0 ? product.purchaseCostMinor : null,
      reorderLevel: product.reorderLevel,
      product,
    }))

  const filteredEntities = entities.filter((entity) => {
    if (fullFilter.category && fullFilter.category !== 'all' && entity.category !== fullFilter.category) return false
    if (fullFilter.productId && fullFilter.productId !== 'all' && entity.productId !== fullFilter.productId) return false
    if (fullFilter.variantId && fullFilter.variantId !== 'all' && entity.entityId !== fullFilter.variantId) return false
    return true
  })
  const entityMap = new Map(filteredEntities.map((entity) => [entity.entityId, entity]))
  const fallbackEntityByProduct = new Map<string, string>()
  for (const entity of filteredEntities) {
    if (!fallbackEntityByProduct.has(entity.productId)) {
      fallbackEntityByProduct.set(entity.productId, entity.entityId)
    }
  }

  const comparableWeeks = Math.floor(window.dayCount / 7)
  const xyzReady = comparableWeeks >= config.xyzMinComparableWeeks
  const xyzStatusMessage = xyzReady
    ? `${comparableWeeks} comparable 7-day week(s) ending ${window.endDate} (minimum ${config.xyzMinComparableWeeks}).`
    : `Not enough comparable weekly history: ${comparableWeeks} full week(s) (${window.dayCount} days) available, minimum ${config.xyzMinComparableWeeks} required.`

  interface ProductAccum {
    grossUnitsSold: number
    returnedUnits: number
    grossRevenueMinor: number
    discountsMinor: number
    returnsMinor: number
    cogsMinor: number
    returnedCogsMinor: number
    variableOtherMinor: number
    allocatedCourierMinor: number
    anyLineMissingCost: boolean
    sawLine: boolean
    weeklyNetUnits: number[]
    orderIds: Set<string>
    returnIds: Set<string>
    movementIds: Set<string>
    receiptIds: Set<string>
    lastSoldDate: string | null
    lastReceivedDate: string | null
  }

  const accumMap = new Map<string, ProductAccum>()
  const ensure = (entityId: string): ProductAccum => {
    let acc = accumMap.get(entityId)
    if (!acc) {
      acc = {
        grossUnitsSold: 0,
        returnedUnits: 0,
        grossRevenueMinor: 0,
        discountsMinor: 0,
        returnsMinor: 0,
        cogsMinor: 0,
        returnedCogsMinor: 0,
        variableOtherMinor: 0,
        allocatedCourierMinor: 0,
        anyLineMissingCost: false,
        sawLine: false,
        weeklyNetUnits: new Array<number>(Math.max(0, comparableWeeks)).fill(0),
        orderIds: new Set(),
        returnIds: new Set(),
        movementIds: new Set(),
        receiptIds: new Set(),
        lastSoldDate: null,
        lastReceivedDate: null,
      }
      accumMap.set(entityId, acc)
    }
    return acc
  }

  const resolveWeeklyBucket = (isoDate: string): number => {
    if (!xyzReady || comparableWeeks <= 0) return -1
    const daysFromEnd = diffDays(isoDate, window.endDate)
    if (daysFromEnd < 0) return -1
    const bucketFromEnd = Math.floor(daysFromEnd / 7)
    if (bucketFromEnd >= comparableWeeks) return -1
    return comparableWeeks - 1 - bucketFromEnd
  }

  const resolveEntityId = (variantId: string | undefined, productId: string): string | undefined => {
    if (variantId) return entityMap.has(variantId) ? variantId : undefined
    if (entityMap.has(productId)) return productId
    return fullFilter.variantId && fullFilter.variantId !== 'all' ? undefined : fallbackEntityByProduct.get(productId)
  }

  // Last received date from goodsReceipts + purchase_receipt stockMovements
  for (const line of data.goodsReceiptLines ?? []) {
    const grn = receiptsById.get(line.goodsReceiptId)
    if (!grn) continue
    if (fullFilter.locationId && fullFilter.locationId !== 'all' && grn.locationId !== fullFilter.locationId) continue
    const entityId = resolveEntityId(line.variantId, line.productId)
    if (!entityId) continue
    const acc = ensure(entityId)
    const date = grn.receivedDate.slice(0, 10)
    if (date <= window.endDate && (!acc.lastReceivedDate || date > acc.lastReceivedDate)) {
      acc.lastReceivedDate = date
    }
    acc.receiptIds.add(grn.id)
  }

  for (const movement of data.stockMovements) {
    if (fullFilter.locationId && fullFilter.locationId !== 'all' && (movement.locationId || 'unassigned') !== fullFilter.locationId) continue
    const entityId = resolveEntityId(movement.variantId, movement.productId)
    if (!entityId) continue
    const acc = ensure(entityId)
    const date = movement.occurredAt.slice(0, 10)
    if (movement.kind === 'purchase_receipt' && date <= window.endDate) {
      if (!acc.lastReceivedDate || date > acc.lastReceivedDate) acc.lastReceivedDate = date
      acc.movementIds.add(movement.id)
    }
  }

  // Sales lines from completed orders
  const orderLineById = new Map<string, AllocatedLine>()
  for (const order of data.orders) {
    if (!isCompletedOrder(order)) continue
    const orderDate = order.orderDate.slice(0, 10)
    if (orderDate > window.endDate) continue
    const allItems = itemsByOrder.get(order.id) ?? []
    const allocatedLines = allocateOrderLines(order, allItems, courierActualByOrder, productsById, variantsById, data.productCostHistory)
    for (const line of allocatedLines) {
      orderLineById.set(line.item.id, line)
      if (!lineMatchesFilter(line, fullFilter)) continue
      const entityId = resolveEntityId(line.item.variantId, line.item.productId)
      if (!entityId) continue
      const acc = ensure(entityId)
      if (!acc.lastSoldDate || orderDate > acc.lastSoldDate) acc.lastSoldDate = orderDate

      if (!inDateRange(orderDate, window.startDate, window.endDate)) continue
      acc.sawLine = true
      acc.grossUnitsSold += line.item.quantity
      acc.grossRevenueMinor += line.grossRevenueMinor
      acc.discountsMinor += line.lineDiscountMinor + line.allocatedOrderDiscountMinor
      acc.cogsMinor += line.cogsMinor
      acc.variableOtherMinor += line.variableOtherMinor
      acc.allocatedCourierMinor += line.allocatedCourierMinor
      if (!line.hasCostData) acc.anyLineMissingCost = true
      acc.orderIds.add(order.id)
      const weekIdx = resolveWeeklyBucket(orderDate)
      if (weekIdx >= 0) acc.weeklyNetUnits[weekIdx] += line.item.quantity
    }
  }

  // Returns from SaleReturn (authoritative; no double counting with matching stockMovements)
  for (const ret of saleReturns) {
    const retDate = ret.createdAt.slice(0, 10)
    if (!inDateRange(retDate, window.startDate, window.endDate)) continue
    const linkedLine = orderLineById.get(ret.originalOrderItemId)
    if (fullFilter.channel && fullFilter.channel !== 'all' && orderChannel(linkedLine?.order) !== fullFilter.channel) continue
    if (fullFilter.staffId && fullFilter.staffId !== 'all' && (ret.staffId || linkedLine?.staffId || 'unassigned') !== fullFilter.staffId) continue
    if (fullFilter.locationId && fullFilter.locationId !== 'all' && (ret.locationId || 'unassigned') !== fullFilter.locationId) continue
    const entityId = resolveEntityId(ret.variantId, linkedLine?.item.productId ?? '')
    if (!entityId) continue
    const entity = entityMap.get(entityId)
    const acc = ensure(entityId)
    acc.returnedUnits += ret.quantity
    acc.returnsMinor += Math.max(0, ret.refundAmountMinor)
    if (ret.inspectionResult === 'sellable') {
      const unitCost = linkedLine?.unitPurchaseCostMinor ?? entity?.unitCostMinor ?? 0
      acc.returnedCogsMinor += unitCost * ret.quantity
    }
    acc.returnIds.add(ret.id)
    const weekIdx = resolveWeeklyBucket(retDate)
    if (weekIdx >= 0) acc.weeklyNetUnits[weekIdx] = Math.max(0, acc.weeklyNetUnits[weekIdx] - ret.quantity)
  }

  // Legacy return stockMovements not linked to a SaleReturn
  for (const movement of data.stockMovements) {
    if (movement.kind !== 'sellable_return' && movement.kind !== 'damaged_return') continue
    if (saleReturnSourceKeys.has(movement.sourceKey)) continue
    const date = movement.occurredAt.slice(0, 10)
    if (!inDateRange(date, window.startDate, window.endDate)) continue
    if (fullFilter.locationId && fullFilter.locationId !== 'all' && (movement.locationId || 'unassigned') !== fullFilter.locationId) continue
    // Channel/staff cannot be inferred on legacy unlinked movements
    if (fullFilter.channel && fullFilter.channel !== 'all') continue
    if (fullFilter.staffId && fullFilter.staffId !== 'all') continue
    const entityId = resolveEntityId(movement.variantId, movement.productId)
    if (!entityId) continue
    const entity = entityMap.get(entityId)
    const acc = ensure(entityId)
    const unitSell = entity?.sellingPriceMinor ?? 0
    const unitCost = movement.unitCostMinor ?? entity?.unitCostMinor ?? 0
    acc.returnedUnits += movement.quantity
    acc.returnsMinor += unitSell * movement.quantity
    if (movement.kind === 'sellable_return') acc.returnedCogsMinor += unitCost * movement.quantity
    acc.movementIds.add(movement.id)
    const weekIdx = resolveWeeklyBucket(date)
    if (weekIdx >= 0) acc.weeklyNetUnits[weekIdx] = Math.max(0, acc.weeklyNetUnits[weekIdx] - movement.quantity)
  }

  const rows: ProductAnalyticsRow[] = filteredEntities.map((entity) => {
    const acc = accumMap.get(entity.entityId) ?? {
      grossUnitsSold: 0,
      returnedUnits: 0,
      grossRevenueMinor: 0,
      discountsMinor: 0,
      returnsMinor: 0,
      cogsMinor: 0,
      returnedCogsMinor: 0,
      variableOtherMinor: 0,
      allocatedCourierMinor: 0,
      anyLineMissingCost: false,
      sawLine: false,
      weeklyNetUnits: new Array<number>(Math.max(0, comparableWeeks)).fill(0),
      orderIds: new Set<string>(),
      returnIds: new Set<string>(),
      movementIds: new Set<string>(),
      receiptIds: new Set<string>(),
      lastSoldDate: null,
      lastReceivedDate: null,
    }

    const stock = stockForEntity(
      entity.entityId,
      entity.productId,
      !entity.isLegacyFallback,
      entity.variant,
      entity.product,
      stockBalances,
      fullFilter.locationId,
    )

    const netUnitsSold = Math.max(0, acc.grossUnitsSold - acc.returnedUnits)
    const netRevenueMinor = acc.grossRevenueMinor - acc.discountsMinor - acc.returnsMinor
    const netCogsMinor = acc.cogsMinor - acc.returnedCogsMinor
    const totalCostMinor = netCogsMinor + acc.variableOtherMinor + acc.allocatedCourierMinor
    const hasCompleteCostData = acc.sawLine ? !acc.anyLineMissingCost : entity.unitCostMinor !== null

    const contributionMinor = hasCompleteCostData ? netRevenueMinor - totalCostMinor : null
    const grossMarginPercent = hasCompleteCostData && netRevenueMinor > 0
      ? round1(((netRevenueMinor - netCogsMinor) / netRevenueMinor) * 100)
      : null
    const contributionMarginPercent = contributionMinor !== null && netRevenueMinor > 0
      ? round1((contributionMinor / netRevenueMinor) * 100)
      : null

    const unitsPerDay = window.dayCount > 0 ? netUnitsSold / window.dayCount : 0
    const unitsPerWeek = unitsPerDay * 7
    const sellThroughDenominator = netUnitsSold + stock.available
    const sellThroughPercent = sellThroughDenominator > 0 ? round1((netUnitsSold / sellThroughDenominator) * 100) : null
    const daysOfInventoryRemaining = unitsPerDay > 0 ? round1(stock.available / unitsPerDay) : null
    const returnRatePercent = acc.grossUnitsSold > 0 ? round1((acc.returnedUnits / acc.grossUnitsSold) * 100) : null

    const sellableStockValueMinor = entity.unitCostMinor !== null ? stock.available * entity.unitCostMinor : null
    const totalOnHandValueMinor = entity.unitCostMinor !== null ? stock.onHand * entity.unitCostMinor : null
    const quarantinedStockValueMinor = entity.unitCostMinor !== null ? stock.damagedQuarantined * entity.unitCostMinor : null

    const stockAgeDays = acc.lastReceivedDate ? Math.max(0, diffDays(acc.lastReceivedDate, window.endDate)) : null
    const daysSinceLastSale = acc.lastSoldDate ? Math.max(0, diffDays(acc.lastSoldDate, window.endDate)) : null

    // XYZ stability
    let xyzClass: XyzClass = 'insufficient_history'
    let xyzCv: number | null = null
    let xyzReason = xyzStatusMessage
    if (xyzReady) {
      const mean = acc.weeklyNetUnits.reduce((sum, val) => sum + val, 0) / acc.weeklyNetUnits.length
      if (mean <= 0) {
        xyzClass = 'no_demand'
        xyzCv = null
        xyzReason = `Zero net units sold across ${acc.weeklyNetUnits.length} comparable weeks.`
      } else {
        const variance = acc.weeklyNetUnits.reduce((sum, val) => sum + (val - mean) ** 2, 0) / acc.weeklyNetUnits.length
        const cv = Math.sqrt(variance) / mean
        xyzCv = round2(cv)
        if (cv <= config.xyzXMaxCv) {
          xyzClass = 'X'
          xyzReason = `Stable demand (CV ${xyzCv} ≤ ${config.xyzXMaxCv}) over ${acc.weeklyNetUnits.length} weeks.`
        } else if (cv <= config.xyzYMaxCv) {
          xyzClass = 'Y'
          xyzReason = `Variable demand (CV ${xyzCv} ≤ ${config.xyzYMaxCv}) over ${acc.weeklyNetUnits.length} weeks.`
        } else {
          xyzClass = 'Z'
          xyzReason = `Erratic demand (CV ${xyzCv} > ${config.xyzYMaxCv}) over ${acc.weeklyNetUnits.length} weeks.`
        }
      }
    }

    const velocityClass: VelocityClass = netUnitsSold === 0
      ? 'no_sales'
      : unitsPerWeek >= config.fastMovingMinUnitsPerWeek
        ? 'fast_moving'
        : unitsPerWeek <= config.slowMovingMaxUnitsPerWeek
          ? 'slow_moving'
          : 'steady'

    const isHighReturn = acc.grossUnitsSold >= config.highReturnMinSoldUnits
      && returnRatePercent !== null
      && returnRatePercent >= config.highReturnRateMinPercent

    const isLowMargin = contributionMarginPercent !== null
      ? contributionMarginPercent < config.lowMarginMaxPercent
      : null

    const isAgedStock = stock.onHand > 0 && stockAgeDays !== null
      ? stockAgeDays >= config.agedStockMinDays
      : null

    const isDeadStock = entity.active && stock.onHand > 0 && netUnitsSold === 0

    const riskHorizonDays = config.stockoutLeadTimeDays + config.stockoutSafetyBufferDays
    let stockoutRiskReason: string | null = null
    if (entity.active) {
      if (daysOfInventoryRemaining !== null && daysOfInventoryRemaining <= riskHorizonDays) {
        stockoutRiskReason = `${daysOfInventoryRemaining}d cover ≤ ${riskHorizonDays}d (lead ${config.stockoutLeadTimeDays}d + buffer ${config.stockoutSafetyBufferDays}d)`
      } else if (stock.available <= entity.reorderLevel && (entity.reorderLevel > 0 || stock.available === 0)) {
        stockoutRiskReason = `Available ${stock.available} ≤ reorder level ${entity.reorderLevel}`
      }
    }

    return {
      entityId: entity.entityId,
      productId: entity.productId,
      variantId: entity.variantId,
      sku: entity.sku,
      productName: entity.productName,
      variantName: entity.variantName,
      category: entity.category,
      active: entity.active,
      isLegacyFallback: entity.isLegacyFallback,
      grossUnitsSold: acc.grossUnitsSold,
      returnedUnits: acc.returnedUnits,
      netUnitsSold,
      grossRevenueMinor: acc.grossRevenueMinor,
      discountsMinor: acc.discountsMinor,
      returnsMinor: acc.returnsMinor,
      netRevenueMinor,
      cogsMinor: netCogsMinor,
      variableOtherMinor: acc.variableOtherMinor,
      allocatedCourierMinor: acc.allocatedCourierMinor,
      totalCostMinor,
      contributionMinor,
      grossMarginPercent,
      contributionMarginPercent,
      hasCompleteCostData,
      unitCostMinor: entity.unitCostMinor,
      sellingPriceMinor: entity.sellingPriceMinor,
      onHand: stock.onHand,
      reserved: stock.reserved,
      available: stock.available,
      incoming: stock.incoming,
      damagedQuarantined: stock.damagedQuarantined,
      returnedAwaitingInspection: stock.returnedAwaitingInspection,
      reorderLevel: entity.reorderLevel,
      sellableStockValueMinor,
      totalOnHandValueMinor,
      quarantinedStockValueMinor,
      unitsPerDay: round2(unitsPerDay),
      unitsPerWeek: round2(unitsPerWeek),
      sellThroughPercent,
      daysOfInventoryRemaining,
      returnRatePercent,
      lastReceivedDate: acc.lastReceivedDate,
      lastSoldDate: acc.lastSoldDate,
      stockAgeDays,
      daysSinceLastSale,
      abcRevenueClass: 'no_sales',
      abcRevenueCumulativePercent: null,
      abcContributionClass: 'unavailable',
      abcContributionCumulativePercent: null,
      xyzClass,
      xyzCv,
      xyzWeeklyUnits: acc.weeklyNetUnits,
      xyzReason,
      velocityClass,
      isHighReturn,
      isLowMargin,
      isAgedStock,
      isDeadStock,
      isStockoutRisk: stockoutRiskReason !== null,
      stockoutRiskReason,
      orderIds: Array.from(acc.orderIds),
      returnIds: Array.from(acc.returnIds),
      movementIds: Array.from(acc.movementIds),
      receiptIds: Array.from(acc.receiptIds),
    }
  })

  const revenueAbc = assignAbcClasses(rows, (row) => row.netRevenueMinor, config.abcABandPercent, config.abcBBandPercent)
  const contributionAbc = assignAbcClasses(rows, (row) => row.contributionMinor, config.abcABandPercent, config.abcBBandPercent)

  for (const row of rows) {
    const rev = revenueAbc.classes.get(row.entityId)
    if (rev) {
      row.abcRevenueClass = rev.cls
      row.abcRevenueCumulativePercent = rev.cumulativePercent
    }
    const con = contributionAbc.classes.get(row.entityId)
    if (con) {
      row.abcContributionClass = con.cls
      row.abcContributionCumulativePercent = con.cumulativePercent
    }
  }

  const fastMoving = rows.filter((row) => row.velocityClass === 'fast_moving').sort((a, b) => b.unitsPerWeek - a.unitsPerWeek)
  const slowMoving = rows.filter((row) => row.velocityClass === 'slow_moving' || row.velocityClass === 'no_sales').sort((a, b) => a.unitsPerWeek - b.unitsPerWeek)
  const highReturn = rows.filter((row) => row.isHighReturn).sort((a, b) => (b.returnRatePercent ?? 0) - (a.returnRatePercent ?? 0))
  const lowMargin = rows.filter((row) => row.isLowMargin === true).sort((a, b) => (a.contributionMarginPercent ?? 0) - (b.contributionMarginPercent ?? 0))
  const agedStock = rows.filter((row) => row.isAgedStock === true).sort((a, b) => (b.stockAgeDays ?? 0) - (a.stockAgeDays ?? 0))
  const deadStock = rows.filter((row) => row.isDeadStock).sort((a, b) => (b.totalOnHandValueMinor ?? 0) - (a.totalOnHandValueMinor ?? 0))
  const stockoutRisk = rows.filter((row) => row.isStockoutRisk).sort((a, b) => (a.daysOfInventoryRemaining ?? 9999) - (b.daysOfInventoryRemaining ?? 9999))

  const definitions: SegmentDefinitionSummary[] = [
    {
      id: 'abc_revenue',
      title: 'ABC by Net Revenue',
      formula: `Cumulative share of net revenue: A ≤ ${config.abcABandPercent}%, B ≤ ${config.abcBBandPercent}%, C > ${config.abcBBandPercent}%`,
      periodLabel: window.label,
      basisLabel: 'Net revenue = gross − line/order discounts − returns',
      count: revenueAbc.ordered.filter((r) => r.abcRevenueClass === 'A').length,
    },
    {
      id: 'abc_contribution',
      title: 'ABC by Contribution',
      formula: `Cumulative share of positive contribution: A ≤ ${config.abcABandPercent}%, B ≤ ${config.abcBBandPercent}%, C > ${config.abcBBandPercent}%`,
      periodLabel: window.label,
      basisLabel: 'Contribution = net revenue − COGS − variable/courier costs (complete cost only)',
      count: contributionAbc.ordered.filter((r) => r.abcContributionClass === 'A').length,
    },
    {
      id: 'xyz',
      title: 'XYZ Demand Stability',
      formula: `CV = σ ÷ μ across comparable full weeks: X ≤ ${config.xyzXMaxCv}, Y ≤ ${config.xyzYMaxCv}, Z > ${config.xyzYMaxCv}`,
      periodLabel: `${comparableWeeks} full week(s) ending ${window.endDate}`,
      basisLabel: xyzReady ? 'Computed from weekly net units sold' : `Insufficient history (need ${config.xyzMinComparableWeeks} weeks)`,
      count: xyzReady ? rows.filter((r) => r.xyzClass === 'X' || r.xyzClass === 'Y' || r.xyzClass === 'Z').length : 0,
    },
    {
      id: 'fast_moving',
      title: 'Fast-Moving',
      formula: `Net units/week ≥ ${config.fastMovingMinUnitsPerWeek}`,
      periodLabel: window.label,
      basisLabel: `Net units ÷ (${window.dayCount} days ÷ 7)`,
      count: fastMoving.length,
    },
    {
      id: 'slow_moving',
      title: 'Slow-Moving / Zero Sales',
      formula: `Net units/week ≤ ${config.slowMovingMaxUnitsPerWeek} (incl. 0)`,
      periodLabel: window.label,
      basisLabel: `Net units ÷ (${window.dayCount} days ÷ 7)`,
      count: slowMoving.length,
    },
    {
      id: 'high_return',
      title: 'High-Return',
      formula: `Returned ÷ gross sold ≥ ${config.highReturnRateMinPercent}% (min ${config.highReturnMinSoldUnits} units sold)`,
      periodLabel: window.label,
      basisLabel: 'SaleReturn + legacy unlinked return movements',
      count: highReturn.length,
    },
    {
      id: 'low_margin',
      title: 'Low-Margin',
      formula: `Contribution margin < ${config.lowMarginMaxPercent}% (complete cost data required)`,
      periodLabel: window.label,
      basisLabel: 'Missing cost records marked unavailable, never 100% margin',
      count: lowMargin.length,
    },
    {
      id: 'aged_stock',
      title: 'Aged Stock',
      formula: `Days since last goods receipt ≥ ${config.agedStockMinDays}d with onHand > 0`,
      periodLabel: `As of ${window.endDate}`,
      basisLabel: 'Uses dated GRN / purchase_receipt movement; unknown if absent',
      count: agedStock.length,
    },
    {
      id: 'dead_stock',
      title: 'Dead Stock',
      formula: 'Active variant with onHand > 0 and 0 net units sold in window',
      periodLabel: window.label,
      basisLabel: 'Sellable + reserved stock on hand',
      count: deadStock.length,
    },
    {
      id: 'stockout_risk',
      title: 'Stockout Risk',
      formula: `Days of cover ≤ ${config.stockoutLeadTimeDays + config.stockoutSafetyBufferDays}d (lead ${config.stockoutLeadTimeDays}d + buffer ${config.stockoutSafetyBufferDays}d) OR available ≤ reorder level`,
      periodLabel: window.label,
      basisLabel: 'Available = max(0, onHand − reserved)',
      count: stockoutRisk.length,
    },
  ]

  return {
    window,
    config,
    comparableWeeks,
    xyzStatus: xyzReady ? 'ready' : 'insufficient_history',
    xyzStatusMessage,
    rows,
    abcByRevenue: revenueAbc.ordered,
    abcByContribution: contributionAbc.ordered,
    xyzRows: rows,
    fastMoving,
    slowMoving,
    highReturn,
    lowMargin,
    agedStock,
    deadStock,
    stockoutRisk,
    definitions,
    totals: {
      sellableStockValueMinor: rows.reduce((sum, r) => sum + (r.sellableStockValueMinor ?? 0), 0),
      totalOnHandValueMinor: rows.reduce((sum, r) => sum + (r.totalOnHandValueMinor ?? 0), 0),
      quarantinedStockValueMinor: rows.reduce((sum, r) => sum + (r.quarantinedStockValueMinor ?? 0), 0),
      sellableUnits: rows.reduce((sum, r) => sum + r.available, 0),
      reservedUnits: rows.reduce((sum, r) => sum + r.reserved, 0),
      quarantinedUnits: rows.reduce((sum, r) => sum + r.damagedQuarantined, 0),
      deadStockValueMinor: deadStock.reduce((sum, r) => sum + (r.totalOnHandValueMinor ?? 0), 0),
      costMissingCount: rows.filter((r) => r.unitCostMinor === null).length,
    },
  }
}

export function calculateSupplierPerformance(
  data: SharedBusinessData,
  asOfDate: string,
): SupplierPerformanceRow[] {
  const purchaseOrders = data.purchaseOrders ?? []
  const purchaseOrderLines = data.purchaseOrderLines ?? []
  const goodsReceipts = data.goodsReceipts ?? []
  const goodsReceiptLines = data.goodsReceiptLines ?? []
  const purchaseReturns = data.purchaseReturns ?? []

  const poById = new Map(purchaseOrders.map((po) => [po.id, po]))

  return data.suppliers.map((supplier) => {
    const pos = purchaseOrders.filter((po) => po.supplierId === supplier.id && po.status !== 'cancelled')
    const poIds = new Set(pos.map((po) => po.id))
    const poLines = purchaseOrderLines.filter((line) => poIds.has(line.purchaseOrderId))
    const grns = goodsReceipts.filter((grn) => grn.supplierId === supplier.id)
    const grnIds = new Set(grns.map((grn) => grn.id))
    const grnLines = goodsReceiptLines.filter((line) => grnIds.has(line.goodsReceiptId))
    const returns = purchaseReturns.filter((ret) => ret.supplierId === supplier.id)
    const bills = data.supplierBills.filter((bill) => bill.supplierId === supplier.id && bill.status !== 'cancelled')

    const orderedUnits = poLines.reduce((sum, line) => sum + line.orderedQty, 0)
    const receivedGoodUnits = grnLines.reduce((sum, line) => sum + line.receivedQty, 0)
    const damagedUnits = grnLines.reduce((sum, line) => sum + line.damagedQty, 0)
    const totalReceivedUnits = receivedGoodUnits + damagedUnits
    const returnedUnits = returns.reduce((sum, ret) => sum + ret.quantity, 0)
    const returnCreditMinor = returns.reduce((sum, ret) => sum + ret.totalCreditMinor, 0)

    let onTimeCount = 0
    let onTimeSampleCount = 0
    let leadTimeSum = 0
    let leadTimeSampleCount = 0

    for (const grn of grns) {
      if (grn.receivedDate.slice(0, 10) > asOfDate) continue
      const po = grn.purchaseOrderId ? poById.get(grn.purchaseOrderId) : undefined
      if (!po) continue
      const receivedDay = grn.receivedDate.slice(0, 10)
      if (po.orderDate) {
        const days = diffDays(po.orderDate, receivedDay)
        if (days >= 0) {
          leadTimeSum += days
          leadTimeSampleCount += 1
        }
      }
      if (po.expectedDate) {
        onTimeSampleCount += 1
        if (receivedDay <= po.expectedDate.slice(0, 10)) onTimeCount += 1
      }
    }

    const totalBilledMinor = bills.reduce((sum, bill) => sum + bill.amountMinor, 0)
    const openPayableMinor = supplierOutstanding(data, supplier.id)

    return {
      supplierId: supplier.id,
      name: supplier.name,
      purchaseOrderCount: pos.length,
      goodsReceiptCount: grns.length,
      orderedUnits,
      receivedGoodUnits,
      damagedUnits,
      returnedUnits,
      returnCreditMinor,
      fillRatePercent: orderedUnits > 0 ? round1((receivedGoodUnits / orderedUnits) * 100) : null,
      damagedRatePercent: totalReceivedUnits > 0 ? round1((damagedUnits / totalReceivedUnits) * 100) : null,
      onTimeDeliveryRatePercent: onTimeSampleCount > 0 ? round1((onTimeCount / onTimeSampleCount) * 100) : null,
      onTimeSampleCount,
      averageLeadTimeDays: leadTimeSampleCount > 0 ? round1(leadTimeSum / leadTimeSampleCount) : null,
      leadTimeSampleCount,
      totalBilledMinor,
      openPayableMinor,
      purchaseOrderIds: pos.map((po) => po.id),
      goodsReceiptIds: grns.map((grn) => grn.id),
      purchaseReturnIds: returns.map((ret) => ret.id),
    }
  }).sort((left, right) => right.totalBilledMinor - left.totalBilledMinor || left.name.localeCompare(right.name))
}

interface BreakdownAccum {
  label: string
  sublabel?: string
  orderIds: Set<string>
  returnIds: Set<string>
  grossUnitsSold: number
  returnedUnits: number
  grossRevenueMinor: number
  discountsMinor: number
  returnsMinor: number
  cogsMinor: number
  variableOtherMinor: number
  allocatedCourierMinor: number
  missingCost: boolean
}

function finalizeBreakdowns(map: Map<string, BreakdownAccum>): SalesBreakdownRow[] {
  const rows = Array.from(map.entries()).map(([key, acc]) => {
    const netSalesMinor = acc.grossRevenueMinor - acc.discountsMinor - acc.returnsMinor
    const netUnitsSold = Math.max(0, acc.grossUnitsSold - acc.returnedUnits)
    const contributionMinor = acc.missingCost ? null : netSalesMinor - acc.cogsMinor - acc.variableOtherMinor - acc.allocatedCourierMinor
    return {
      key,
      label: acc.label,
      sublabel: acc.sublabel,
      orderCount: acc.orderIds.size,
      grossUnitsSold: acc.grossUnitsSold,
      returnedUnits: acc.returnedUnits,
      netUnitsSold,
      grossRevenueMinor: acc.grossRevenueMinor,
      discountsMinor: acc.discountsMinor,
      returnsMinor: acc.returnsMinor,
      netSalesMinor,
      contributionMinor,
      sharePercent: 0,
      averageOrderValueMinor: acc.orderIds.size > 0 ? Math.round(netSalesMinor / acc.orderIds.size) : null,
      orderIds: Array.from(acc.orderIds),
      returnIds: Array.from(acc.returnIds),
    }
  })
  const totalNet = rows.reduce((sum, row) => sum + row.netSalesMinor, 0)
  for (const row of rows) {
    row.sharePercent = totalNet > 0 ? round1((row.netSalesMinor / totalNet) * 100) : 0
  }
  return rows.sort((left, right) => right.netSalesMinor - left.netSalesMinor || left.label.localeCompare(right.label))
}

export function calculateShopAnalytics(
  data: SharedBusinessData,
  filter: ShopAnalyticsFilter = { preset: '90d' },
  rfmConfig: RfmConfig = DEFAULT_RFM_CONFIG,
  productConfig: ProductSegmentConfig = DEFAULT_PRODUCT_SEGMENT_CONFIG,
): ShopAnalyticsResult {
  const business = data.businessProfiles[0]
  const snapshotDate = business?.snapshotDate || new Date().toISOString().slice(0, 10)
  const window = resolveAnalyticsWindow(data, filter)

  const productsById = new Map(data.products.map((product) => [product.id, product]))
  const variantsById = new Map((data.productVariants ?? []).map((variant) => [variant.id, variant]))
  const locationsById = new Map((data.locations ?? []).map((loc) => [loc.id, loc]))
  const itemsByOrder = buildItemsByOrderMap(data.orderItems)
  const courierActualByOrder = buildCourierActualMap(data)
  const saleReturns = (data.saleReturns ?? []).filter((ret) => ret.status !== 'requested')
  const saleReturnSourceKeys = indexSaleReturnsBySource(saleReturns)

  const channelMap = new Map<string, BreakdownAccum>()
  const locationMap = new Map<string, BreakdownAccum>()
  const staffMap = new Map<string, BreakdownAccum>()
  const categoryMap = new Map<string, BreakdownAccum>()
  const productMap = new Map<string, BreakdownAccum>()
  const skuMap = new Map<string, BreakdownAccum>()

  const pushTo = (
    target: Map<string, BreakdownAccum>,
    key: string,
    label: string,
    sublabel: string | undefined,
    orderId: string,
    grossUnits: number,
    grossRevenueMinor: number,
    discountsMinor: number,
    cogsMinor: number,
    variableOtherMinor: number,
    allocatedCourierMinor: number,
    missingCost: boolean,
  ) => {
    let acc = target.get(key)
    if (!acc) {
      acc = {
        label,
        sublabel,
        orderIds: new Set(),
        returnIds: new Set(),
        grossUnitsSold: 0,
        returnedUnits: 0,
        grossRevenueMinor: 0,
        discountsMinor: 0,
        returnsMinor: 0,
        cogsMinor: 0,
        variableOtherMinor: 0,
        allocatedCourierMinor: 0,
        missingCost: false,
      }
      target.set(key, acc)
    }
    if (orderId) acc.orderIds.add(orderId)
    acc.grossUnitsSold += grossUnits
    acc.grossRevenueMinor += grossRevenueMinor
    acc.discountsMinor += discountsMinor
    acc.cogsMinor += cogsMinor
    acc.variableOtherMinor += variableOtherMinor
    acc.allocatedCourierMinor += allocatedCourierMinor
    if (missingCost) acc.missingCost = true
  }

  const pushReturnTo = (
    target: Map<string, BreakdownAccum>,
    key: string,
    label: string,
    sublabel: string | undefined,
    units: number,
    refundMinor: number,
    returnedCogsMinor: number,
    sourceId: string,
  ) => {
    let acc = target.get(key)
    if (!acc) {
      acc = {
        label,
        sublabel,
        orderIds: new Set(),
        returnIds: new Set(),
        grossUnitsSold: 0,
        returnedUnits: 0,
        grossRevenueMinor: 0,
        discountsMinor: 0,
        returnsMinor: 0,
        cogsMinor: 0,
        variableOtherMinor: 0,
        allocatedCourierMinor: 0,
        missingCost: false,
      }
      target.set(key, acc)
    }
    acc.returnIds.add(sourceId)
    acc.returnedUnits += units
    acc.returnsMinor += refundMinor
    acc.cogsMinor -= returnedCogsMinor
  }

  let completedOrderCount = 0
  let excludedOrderCount = 0
  let grossUnitsSold = 0
  let returnedUnits = 0
  let grossRevenueMinor = 0
  let discountsMinor = 0
  let returnsMinor = 0
  let cogsMinor = 0
  let returnedCogsMinor = 0
  let variableCostMinor = 0
  let missingCostEvidence = false
  let costedNetMinor = 0
  let totalNetBeforeReturnsMinor = 0

  const orderLineById = new Map<string, AllocatedLine>()
  for (const order of data.orders) {
    const orderDate = order.orderDate.slice(0, 10)
    const allItems = itemsByOrder.get(order.id) ?? []
    const allocatedLines = allocateOrderLines(order, allItems, courierActualByOrder, productsById, variantsById, data.productCostHistory)
    if (isCompletedOrder(order)) for (const line of allocatedLines) orderLineById.set(line.item.id, line)

    if (!inDateRange(orderDate, window.startDate, window.endDate)) continue
    if (!isCompletedOrder(order)) {
      excludedOrderCount += 1
      continue
    }

    const matchingLines = allocatedLines.filter((line) => lineMatchesFilter(line, filter))
    const hasLineFilter = Boolean(
      (filter.locationId && filter.locationId !== 'all')
      || (filter.category && filter.category !== 'all')
      || (filter.productId && filter.productId !== 'all')
      || (filter.variantId && filter.variantId !== 'all'),
    )
    if (filter.channel && filter.channel !== 'all' && orderChannel(order) !== filter.channel) continue
    if (filter.staffId && filter.staffId !== 'all' && (order.staffId || 'unassigned') !== filter.staffId) continue
    if (hasLineFilter && !matchingLines.length) continue

    completedOrderCount += 1

    for (const line of matchingLines) {
      const lineDisc = line.lineDiscountMinor + line.allocatedOrderDiscountMinor
      const locLabel = line.locationId === 'unassigned'
        ? 'Unassigned location'
        : (locationsById.get(line.locationId)?.name ?? line.locationId)
      const staffLabel = line.staffId === 'unassigned' ? 'Unassigned staff' : line.staffId
      const prodName = line.product?.name ?? line.item.productId
      const skuSublabel = line.variant ? `${prodName} · ${line.variant.displayName}` : prodName
      const missingCost = !line.hasCostData
      if (missingCost) missingCostEvidence = true

      grossUnitsSold += line.item.quantity
      grossRevenueMinor += line.grossRevenueMinor
      discountsMinor += lineDisc
      cogsMinor += line.cogsMinor
      variableCostMinor += line.variableOtherMinor + line.allocatedCourierMinor
      totalNetBeforeReturnsMinor += line.netRevenueBeforeReturnsMinor
      if (line.hasCostData) costedNetMinor += line.netRevenueBeforeReturnsMinor

      pushTo(channelMap, orderChannel(order), labelForChannel(orderChannel(order)), undefined, order.id, line.item.quantity, line.grossRevenueMinor, lineDisc, line.cogsMinor, line.variableOtherMinor, line.allocatedCourierMinor, missingCost)
      pushTo(locationMap, line.locationId, locLabel, undefined, order.id, line.item.quantity, line.grossRevenueMinor, lineDisc, line.cogsMinor, line.variableOtherMinor, line.allocatedCourierMinor, missingCost)
      pushTo(staffMap, line.staffId, staffLabel, undefined, order.id, line.item.quantity, line.grossRevenueMinor, lineDisc, line.cogsMinor, line.variableOtherMinor, line.allocatedCourierMinor, missingCost)
      pushTo(categoryMap, line.category, labelForCategory(line.category), undefined, order.id, line.item.quantity, line.grossRevenueMinor, lineDisc, line.cogsMinor, line.variableOtherMinor, line.allocatedCourierMinor, missingCost)
      pushTo(productMap, line.item.productId, prodName, line.product?.sku, order.id, line.item.quantity, line.grossRevenueMinor, lineDisc, line.cogsMinor, line.variableOtherMinor, line.allocatedCourierMinor, missingCost)
      pushTo(skuMap, line.entityId, line.sku, skuSublabel, order.id, line.item.quantity, line.grossRevenueMinor, lineDisc, line.cogsMinor, line.variableOtherMinor, line.allocatedCourierMinor, missingCost)
    }
  }

  for (const ret of saleReturns) {
    if (!inDateRange(ret.createdAt, window.startDate, window.endDate)) continue
    const linkedLine = orderLineById.get(ret.originalOrderItemId)
    if (filter.channel && filter.channel !== 'all' && orderChannel(linkedLine?.order) !== filter.channel) continue
    if (filter.staffId && filter.staffId !== 'all' && (ret.staffId || linkedLine?.staffId || 'unassigned') !== filter.staffId) continue
    if (filter.locationId && filter.locationId !== 'all' && (ret.locationId || 'unassigned') !== filter.locationId) continue
    if (filter.category && filter.category !== 'all' && linkedLine?.category !== filter.category) continue
    if (filter.productId && filter.productId !== 'all' && linkedLine?.item.productId !== filter.productId) continue
    if (filter.variantId && filter.variantId !== 'all' && linkedLine?.entityId !== filter.variantId) continue

    const product = linkedLine?.product ?? (linkedLine ? productsById.get(linkedLine.item.productId) : undefined)
    const variant = variantsById.get(ret.variantId)
    const entityId = variant?.id ?? linkedLine?.entityId ?? ret.variantId
    const sku = linkedLine?.sku ?? variant?.sku ?? product?.sku ?? ret.variantId
    const category = linkedLine?.category ?? categoryForProduct(product)
    const locId = ret.locationId || 'unassigned'
    const locLabel = locId === 'unassigned' ? 'Unassigned location' : (locationsById.get(locId)?.name ?? locId)
    const staffId = ret.staffId || linkedLine?.staffId || 'unassigned'
    const staffLabel = staffId === 'unassigned' ? 'Unassigned staff' : staffId
    const channel = orderChannel(linkedLine?.order)
    const refundMinor = Math.max(0, ret.refundAmountMinor)
    const retCogs = ret.inspectionResult === 'sellable'
      ? (linkedLine?.unitPurchaseCostMinor ?? variant?.purchaseCostMinor ?? product?.purchaseCostMinor ?? 0) * ret.quantity
      : 0

    returnedUnits += ret.quantity
    returnsMinor += refundMinor
    returnedCogsMinor += retCogs
    if (ret.inspectionResult === 'sellable' && retCogs <= 0) missingCostEvidence = true

    pushReturnTo(channelMap, channel, labelForChannel(channel), undefined, ret.quantity, refundMinor, retCogs, ret.id)
    pushReturnTo(locationMap, locId, locLabel, undefined, ret.quantity, refundMinor, retCogs, ret.id)
    pushReturnTo(staffMap, staffId, staffLabel, undefined, ret.quantity, refundMinor, retCogs, ret.id)
    pushReturnTo(categoryMap, category, labelForCategory(category), undefined, ret.quantity, refundMinor, retCogs, ret.id)
    if (linkedLine) {
      pushReturnTo(productMap, linkedLine.item.productId, product?.name ?? linkedLine.item.productId, product?.sku, ret.quantity, refundMinor, retCogs, ret.id)
    }
    pushReturnTo(skuMap, entityId, sku, variant?.displayName ?? product?.name, ret.quantity, refundMinor, retCogs, ret.id)
  }

  // Legacy unlinked return stockMovements
  for (const movement of data.stockMovements) {
    if (movement.kind !== 'sellable_return' && movement.kind !== 'damaged_return') continue
    if (saleReturnSourceKeys.has(movement.sourceKey)) continue
    if (!inDateRange(movement.occurredAt, window.startDate, window.endDate)) continue
    if (filter.channel && filter.channel !== 'all') continue
    if (filter.staffId && filter.staffId !== 'all') continue
    if (filter.locationId && filter.locationId !== 'all' && (movement.locationId || 'unassigned') !== filter.locationId) continue
    const product = productsById.get(movement.productId)
    const variant = movement.variantId ? variantsById.get(movement.variantId) : undefined
    const category = categoryForProduct(product)
    if (filter.category && filter.category !== 'all' && category !== filter.category) continue
    if (filter.productId && filter.productId !== 'all' && movement.productId !== filter.productId) continue
    const entityId = variant?.id ?? movement.productId
    if (filter.variantId && filter.variantId !== 'all' && entityId !== filter.variantId) continue

    const refundMinor = (variant?.sellingPriceMinor ?? product?.sellingPriceMinor ?? 0) * movement.quantity
    const retCogs = movement.kind === 'sellable_return'
      ? (movement.unitCostMinor ?? variant?.purchaseCostMinor ?? product?.purchaseCostMinor ?? 0) * movement.quantity
      : 0
    const locId = movement.locationId || 'unassigned'
    const locLabel = locId === 'unassigned' ? 'Unassigned location' : (locationsById.get(locId)?.name ?? locId)

    returnedUnits += movement.quantity
    returnsMinor += refundMinor
    returnedCogsMinor += retCogs

    if (movement.kind === 'sellable_return' && retCogs <= 0) missingCostEvidence = true
    pushReturnTo(channelMap, 'unassigned', 'Unassigned channel', undefined, movement.quantity, refundMinor, retCogs, movement.id)
    pushReturnTo(staffMap, 'unassigned', 'Unassigned staff', undefined, movement.quantity, refundMinor, retCogs, movement.id)
    pushReturnTo(locationMap, locId, locLabel, undefined, movement.quantity, refundMinor, retCogs, movement.id)
    pushReturnTo(categoryMap, category, labelForCategory(category), undefined, movement.quantity, refundMinor, retCogs, movement.id)
    pushReturnTo(productMap, movement.productId, product?.name ?? movement.productId, product?.sku, movement.quantity, refundMinor, retCogs, movement.id)
    pushReturnTo(skuMap, entityId, variant?.sku ?? product?.sku ?? movement.productId, variant?.displayName ?? product?.name, movement.quantity, refundMinor, retCogs, movement.id)
  }

  const netCogsMinor = cogsMinor - returnedCogsMinor
  const netSalesMinor = grossRevenueMinor - discountsMinor - returnsMinor
  const contributionMinor = missingCostEvidence ? null : netSalesMinor - netCogsMinor - variableCostMinor
  const netUnitsSold = Math.max(0, grossUnitsSold - returnedUnits)

  const rfm = calculateCustomerRfm(data, window, rfmConfig, filter)
  const products = calculateProductSegmentation(data, window, productConfig, filter)
  const supplierRows = calculateSupplierPerformance(data, window.endDate)

  const sellThroughDenom = netUnitsSold + products.totals.sellableUnits
  const sellThroughPercent = sellThroughDenom > 0 ? round1((netUnitsSold / sellThroughDenom) * 100) : null

  const channelKeys = Array.from(new Set(data.orders.map((order) => orderChannel(order)))).sort()
  const locationKeys = Array.from(
    new Set([
      ...(data.locations ?? []).map((loc) => loc.id),
      ...data.orderItems.map((item) => item.locationId || 'unassigned'),
    ]),
  )
  const staffKeys = Array.from(new Set(data.orders.map((order) => order.staffId || 'unassigned'))).sort()
  const categoryKeys = Array.from(new Set(data.products.map(categoryForProduct))).sort()

  return {
    hasBusiness: Boolean(business),
    businessName: business?.name ?? 'No business workspace',
    snapshotDate,
    window,
    totals: {
      completedOrderCount,
      excludedOrderCount,
      grossUnitsSold,
      returnedUnits,
      netUnitsSold,
      grossRevenueMinor,
      discountsMinor,
      returnsMinor,
      netSalesMinor,
      cogsMinor: netCogsMinor,
      variableCostMinor,
      contributionMinor,
      averageOrderValueMinor: completedOrderCount > 0 ? Math.round(netSalesMinor / completedOrderCount) : null,
      sellThroughPercent,
      activeBuyersCount: rfm.activeBuyersCount,
      newBuyersCount: rfm.newBuyersCount,
      returningBuyersCount: rfm.returningBuyersCount,
      repeatPurchaseRatePercent: rfm.repeatPurchaseRatePercent,
      costCoveragePercent: totalNetBeforeReturnsMinor > 0 ? round1((costedNetMinor / totalNetBeforeReturnsMinor) * 100) : null,
    },
    salesBreakdowns: {
      byChannel: finalizeBreakdowns(channelMap),
      byLocation: finalizeBreakdowns(locationMap),
      byStaff: finalizeBreakdowns(staffMap),
      byCategory: finalizeBreakdowns(categoryMap),
      byProduct: finalizeBreakdowns(productMap),
      bySku: finalizeBreakdowns(skuMap),
    },
    rfm,
    products,
    suppliers: {
      formulaNote: 'Fill rate = received good units ÷ ordered units. Damage rate = damaged ÷ (good + damaged). On-time rate and lead time require PO order/expected dates and linked GRN received dates.',
      rows: supplierRows,
    },
    availableFilters: {
      channels: [{ value: 'all', label: 'All channels' }, ...channelKeys.map((value) => ({ value, label: labelForChannel(value) }))],
      locations: [
        { value: 'all', label: 'All locations' },
        ...locationKeys.map((value) => ({
          value,
          label: value === 'unassigned' ? 'Unassigned location' : (locationsById.get(value)?.name ?? value),
        })),
      ],
      staff: [
        { value: 'all', label: 'All staff' },
        ...staffKeys.map((value) => ({ value, label: value === 'unassigned' ? 'Unassigned staff' : value })),
      ],
      categories: [
        { value: 'all', label: 'All categories' },
        ...categoryKeys.map((value) => ({ value, label: labelForCategory(value) })),
      ],
      variants: [
        { value: 'all', label: 'All SKUs' },
        ...(data.productVariants ?? []).map((variant) => ({ value: variant.id, label: variant.sku, productId: variant.productId })),
      ],
      products: [
        { value: 'all', label: 'All products' },
        ...data.products.map((product) => ({ value: product.id, label: `${product.name} (${product.sku})` })),
      ],
    },
  }
}

