import { calculateCommandCentreSummary, type CommandCentreSummary } from './commandCentre'
import { buildPayablesAging, buildReceivablesAging, type AgingReport } from './khata'
import { resolveSaleCost } from './historicalCosts'
import { calculateLineTotal } from './sales'
import type { Order, OrderItem, Product, SharedBusinessData } from '../types/data'

export type DateRangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'mtd' | 'prev_month' | 'all' | 'custom'

export interface ShopOverviewFilter {
  preset: DateRangePreset
  customStart?: string
  customEnd?: string
  channel?: string
  productId?: string
  category?: string
  comparePrevious?: boolean
}

export interface ResolvedDateWindow {
  startDate: string
  endDate: string
  dayCount: number
  label: string
  previousStartDate: string
  previousEndDate: string
}

export interface PeriodPerformanceKpis {
  grossMerchandiseSalesMinor: number
  discountsMinor: number
  returnsMinor: number
  netSalesMinor: number
  cogsMinor: number
  grossProfitMinor: number
  grossMarginPercent: number | null
  variableFulfilmentMinor: number
  contributionMinor: number
  contributionMarginPercent: number | null
  fixedExpensesMinor: number
  damagedWriteOffMinor: number
  operatingProfitMinor: number | null
  operatingMarginPercent: number | null
  profitBasisLabel: string
  costCoveragePercent: number | null
  orderCount: number
  grossUnitsSold: number
  returnedUnits: number
  netUnitsSold: number
  averageOrderValueMinor: number | null
}

export interface MetricDelta {
  currentMinor: number | null
  previousMinor: number | null
  changePercent: number | null
}

export interface DailySalesProfitPoint {
  date: string
  netSalesMinor: number
  grossProfitMinor: number
  contributionMinor: number
  orderCount: number
  unitsSold: number
}

export interface ProductPerformanceRow {
  productId: string
  variantId?: string
  sku: string
  name: string
  unitsSold: number
  returnedUnits: number
  netUnitsSold: number
  grossRevenueMinor: number
  netRevenueMinor: number
  cogsMinor: number
  totalVariableCostMinor: number
  totalContributionMinor: number
  unitContributionMinor: number | null
  contributionMarginPercent: number | null
  physicalStock: number
  reorderLevel: number
  daysOfCover: number | null
  isLowStock: boolean
}

export interface ChannelMixRow {
  channel: string
  label: string
  orderCount: number
  unitsSold: number
  netSalesMinor: number
  sharePercent: number
}

export interface CategoryMixRow {
  category: string
  label: string
  orderCount: number
  unitsSold: number
  netSalesMinor: number
  sharePercent: number
}

export interface StockHealthSummary {
  totalActiveProducts: number
  totalSellableUnits: number
  totalReservedUnits: number
  totalStockValueMinor: number
  lowStockItems: ProductPerformanceRow[]
  outOfStockCount: number
  stockoutRiskCount: number
}

export interface RecentActivityItem {
  id: string
  at: string
  kind: 'stock' | 'settlement' | 'import' | 'document'
  title: string
  detail: string
  path: string
}

export interface ShopOverviewResult {
  hasBusiness: boolean
  businessName: string
  snapshotDate: string
  window: ResolvedDateWindow
  kpis: PeriodPerformanceKpis
  previousKpis: PeriodPerformanceKpis | null
  deltas: {
    netSales: MetricDelta
    grossProfit: MetricDelta
    contribution: MetricDelta
    orderCount: MetricDelta
    averageOrderValue: MetricDelta
    returns: MetricDelta
  } | null
  trend: DailySalesProfitPoint[]
  topByUnits: ProductPerformanceRow[]
  topByRevenue: ProductPerformanceRow[]
  topByContribution: ProductPerformanceRow[]
  highestUnitContribution: ProductPerformanceRow | null
  channels: ChannelMixRow[]
  categories: CategoryMixRow[]
  stockHealth: StockHealthSummary
  commandSummary: CommandCentreSummary
  receivablesAging: AgingReport
  payablesAging: AgingReport
  receivablesOverdueMinor: number
  payablesOverdueMinor: number
  documentQueue: {
    total: number
    verified: number
    needsReview: number
    flagged: number
  }
  recentActivity: RecentActivityItem[]
  availableChannels: Array<{ value: string; label: string }>
  availableCategories: Array<{ value: string; label: string }>
}

const FIXED_EXPENSE_CATEGORIES = new Set(['rent', 'salaries', 'utilities', 'internet', 'advertising', 'marketing', 'other_fixed'])

const CHANNEL_LABELS: Record<string, string> = {
  cod: 'COD courier',
  pos: 'In-store POS',
  whatsapp: 'WhatsApp / manual',
  instagram: 'Instagram / manual',
  website: 'Website / e-commerce',
  marketplace: 'Marketplace',
  wholesale: 'Wholesale / B2B',
  export: 'Export',
}

function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return isoDate
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function diffDaysInclusive(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00Z`)
  const end = new Date(`${endDate}T00:00:00Z`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1
  return Math.max(1, Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1)
}

function orderChannel(order: Order): string {
  const maybeChannel = (order as Order & { channel?: string }).channel
  return maybeChannel || order.paymentMethod || 'cod'
}

function labelForChannel(channel: string): string {
  return CHANNEL_LABELS[channel] ?? channel.toUpperCase()
}

function categoryForProduct(product: Product | undefined): string {
  return product?.category?.trim() || 'uncategorized'
}

function labelForCategory(category: string): string {
  return category === 'uncategorized' ? 'Uncategorized' : category
}

export function resolveOverviewWindow(data: SharedBusinessData, filter: ShopOverviewFilter): ResolvedDateWindow {
  const anchor = data.businessProfiles[0]?.snapshotDate || new Date().toISOString().slice(0, 10)
  const orderDates = data.orders.map((order) => order.orderDate).filter(Boolean).sort()
  const earliest = orderDates[0] ?? anchor
  const latest = orderDates[orderDates.length - 1]
  const effectiveAnchor = latest && latest > anchor ? latest : anchor

  let startDate = effectiveAnchor
  let endDate = effectiveAnchor
  let label = 'Last 30 days'

  if (filter.preset === 'today') {
    startDate = effectiveAnchor
    endDate = effectiveAnchor
    label = `Snapshot day (${effectiveAnchor})`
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

  return { startDate, endDate, dayCount, label, previousStartDate, previousEndDate }
}

function inDateRange(dateText: string, startDate: string, endDate: string): boolean {
  const day = dateText.slice(0, 10)
  return day >= startDate && day <= endDate
}

interface PeriodComputation {
  kpis: PeriodPerformanceKpis
  dailyMap: Map<string, DailySalesProfitPoint>
  productRows: ProductPerformanceRow[]
  channels: ChannelMixRow[]
  categories: CategoryMixRow[]
}

function computePeriodPerformance(
  data: SharedBusinessData,
  startDate: string,
  endDate: string,
  dayCount: number,
  channelFilter?: string,
  productFilter?: string,
  categoryFilter?: string,
): PeriodComputation {
  const productsById = new Map<string, Product>(data.products.map((product) => [product.id, product]))
  const variantsById = new Map((data.productVariants ?? []).map((variant) => [variant.id, variant]))
  const itemsByOrder = new Map<string, OrderItem[]>()
  for (const item of data.orderItems) {
    const list = itemsByOrder.get(item.orderId) ?? []
    list.push(item)
    itemsByOrder.set(item.orderId, list)
  }

  const courierActualByOrder = new Map<string, number>()
  for (const line of data.courierSettlementLines) {
    if (line.orderId && typeof line.actualCourierFeeMinor === 'number') {
      courierActualByOrder.set(line.orderId, (courierActualByOrder.get(line.orderId) ?? 0) + line.actualCourierFeeMinor)
    }
  }

  const activeOrders = data.orders.filter((order) => {
    if (order.status !== 'confirmed' || order.fulfilmentStatus === 'cancelled' || order.fulfilmentStatus === 'failed') return false
    if (!inDateRange(order.orderDate, startDate, endDate)) return false
    if (channelFilter && channelFilter !== 'all' && orderChannel(order) !== channelFilter) return false
    if (productFilter && productFilter !== 'all') {
      const items = itemsByOrder.get(order.id) ?? []
      if (!items.some((item) => item.productId === productFilter)) return false
    }
    if (categoryFilter && categoryFilter !== 'all') {
      const items = itemsByOrder.get(order.id) ?? []
      if (!items.some((item) => categoryForProduct(productsById.get(item.productId)) === categoryFilter)) return false
    }
    return true
  })

  const dailyMap = new Map<string, DailySalesProfitPoint>()
  const productAccum = new Map<string, {
    unitsSold: number
    returnedUnits: number
    returnValueMinor: number
    grossRevenueMinor: number
    discountShareMinor: number
    cogsMinor: number
    variableOtherMinor: number
  }>()
  const channelAccum = new Map<string, { orderCount: number; unitsSold: number; netSalesMinor: number }>()
  const categoryAccum = new Map<string, { orderCount: number; unitsSold: number; netSalesMinor: number }>()

  let grossMerchandiseSalesMinor = 0
  let discountsMinor = 0
  let cogsMinor = 0
  let variableFulfilmentMinor = 0
  let costedSalesMinor = 0
  let grossUnitsSold = 0

  for (const order of activeOrders) {
    const allItems = itemsByOrder.get(order.id) ?? []
    const relevantItems = productFilter && productFilter !== 'all'
      ? allItems.filter((item) => item.productId === productFilter)
      : allItems
    const categoryItems = categoryFilter && categoryFilter !== 'all'
      ? relevantItems.filter((item) => categoryForProduct(productsById.get(item.productId)) === categoryFilter)
      : relevantItems

    const orderItemsSubtotal = allItems.reduce((sum, item) => sum + calculateLineTotal(item.unitPriceMinor, item.quantity, item.discountMinor), 0)
    const relevantPreDiscount = categoryItems.reduce((sum, item) => sum + item.unitPriceMinor * item.quantity, 0)
    const relevantLineDiscounts = categoryItems.reduce((sum, item) => sum + item.discountMinor, 0)
    const relevantSubtotal = categoryItems.reduce((sum, item) => sum + calculateLineTotal(item.unitPriceMinor, item.quantity, item.discountMinor), 0)

    const orderRatio = orderItemsSubtotal > 0 ? relevantSubtotal / orderItemsSubtotal : (categoryItems.length ? 1 / allItems.length : 0)
    const allocatedOrderDiscount = Math.round(order.discountMinor * orderRatio)
    const orderNetSales = Math.max(0, relevantSubtotal - allocatedOrderDiscount)

    grossMerchandiseSalesMinor += relevantPreDiscount
    discountsMinor += relevantLineDiscounts + allocatedOrderDiscount

    let orderCogs = 0
    let orderPackagingAndOther = 0
    let orderDeliveryFallback = 0
    let orderUnits = 0

    for (const item of categoryItems) {
      const product = productsById.get(item.productId)
      const itemNetShare = relevantSubtotal > 0 ? (calculateLineTotal(item.unitPriceMinor, item.quantity, item.discountMinor) / relevantSubtotal) : 0
      const itemOrderDiscount = Math.round(allocatedOrderDiscount * itemNetShare)
      const itemNetRevenue = Math.max(0, calculateLineTotal(item.unitPriceMinor, item.quantity, item.discountMinor) - itemOrderDiscount)

      const variant = item.variantId ? variantsById.get(item.variantId) : undefined
      const cost = resolveSaleCost(product, variant, data.productCostHistory, order.orderDate)
      const unitPurchase = cost.purchaseCostMinor
      const itemCogs = unitPurchase * item.quantity
      if (product && unitPurchase > 0) costedSalesMinor += itemNetRevenue

      const unitPackaging = cost.packagingCostMinor
      const unitOther = cost.otherVariableCostMinor
      const unitDelivery = product?.deliveryIncludesCourier ? 0 : cost.deliveryCostMinor
      const landed = cost.landedCost
      const extraLanded = (landed?.importCostMinor ?? 0) + (landed?.inboundTransportMinor ?? 0) + (landed?.storageCostMinor ?? 0) + (landed?.paymentProcessingFeeMinor ?? 0) + (landed?.codFeeMinor ?? 0)

      orderCogs += itemCogs
      orderPackagingAndOther += (unitPackaging + unitOther + extraLanded) * item.quantity
      orderDeliveryFallback += unitDelivery * item.quantity
      orderUnits += item.quantity

      const existingProd = productAccum.get(item.productId) ?? {
        unitsSold: 0, returnedUnits: 0, returnValueMinor: 0, grossRevenueMinor: 0, discountShareMinor: 0, cogsMinor: 0, variableOtherMinor: 0,
      }
      existingProd.unitsSold += item.quantity
      existingProd.grossRevenueMinor += item.unitPriceMinor * item.quantity
      existingProd.discountShareMinor += item.discountMinor + itemOrderDiscount
      existingProd.cogsMinor += itemCogs
      existingProd.variableOtherMinor += (unitPackaging + unitOther + extraLanded + unitDelivery) * item.quantity
      productAccum.set(item.productId, existingProd)
    }

    const orderCourierCost = courierActualByOrder.get(order.id) ?? order.expectedCourierFeeMinor ?? 0
    const allocatedCourierCost = Math.round(orderCourierCost * orderRatio)
    const orderVariableFulfilment = orderPackagingAndOther + (allocatedCourierCost > 0 ? allocatedCourierCost : orderDeliveryFallback)

    cogsMinor += orderCogs
    variableFulfilmentMinor += orderVariableFulfilment
    grossUnitsSold += orderUnits

    const dayPoint = dailyMap.get(order.orderDate) ?? {
      date: order.orderDate,
      netSalesMinor: 0,
      grossProfitMinor: 0,
      contributionMinor: 0,
      orderCount: 0,
      unitsSold: 0,
    }
    dayPoint.netSalesMinor += orderNetSales
    dayPoint.grossProfitMinor += orderNetSales - orderCogs
    dayPoint.contributionMinor += orderNetSales - orderCogs - orderVariableFulfilment
    dayPoint.orderCount += 1
    dayPoint.unitsSold += orderUnits
    dailyMap.set(order.orderDate, dayPoint)

    const channelKey = orderChannel(order)
    const channelEntry = channelAccum.get(channelKey) ?? { orderCount: 0, unitsSold: 0, netSalesMinor: 0 }
    channelEntry.orderCount += 1
    channelEntry.unitsSold += orderUnits
    channelEntry.netSalesMinor += orderNetSales
    channelAccum.set(channelKey, channelEntry)

    const categoryItemsByKey = new Map<string, OrderItem[]>()
    for (const item of categoryItems) {
      const key = categoryForProduct(productsById.get(item.productId))
      const categoryItemsList = categoryItemsByKey.get(key) ?? []
      categoryItemsList.push(item)
      categoryItemsByKey.set(key, categoryItemsList)
    }
    for (const [category, items] of categoryItemsByKey) {
      const categorySubtotal = items.reduce((sum, item) => sum + calculateLineTotal(item.unitPriceMinor, item.quantity, item.discountMinor), 0)
      const categoryDiscount = relevantSubtotal > 0 ? Math.round(allocatedOrderDiscount * categorySubtotal / relevantSubtotal) : 0
      const categoryEntry = categoryAccum.get(category) ?? { orderCount: 0, unitsSold: 0, netSalesMinor: 0 }
      categoryEntry.orderCount += 1
      categoryEntry.unitsSold += items.reduce((sum, item) => sum + item.quantity, 0)
      categoryEntry.netSalesMinor += Math.max(0, categorySubtotal - categoryDiscount)
      categoryAccum.set(category, categoryEntry)
    }
  }

  let returnsMinor = 0
  let returnedUnits = 0
  let returnedCogsMinor = 0
  let damagedWriteOffMinor = 0

  const returnSourceKeys = new Set((data.saleReturns ?? []).map((ret) => `sale-return:${ret.id}`))
  const ordersById = new Map(data.orders.map((order) => [order.id, order]))
  const itemsById = new Map(data.orderItems.map((item) => [item.id, item]))
  for (const ret of data.saleReturns ?? []) {
    if (ret.status === 'requested' || !inDateRange(ret.createdAt, startDate, endDate)) continue
    const order = ordersById.get(ret.originalOrderId)
    const item = itemsById.get(ret.originalOrderItemId)
    if (!order || !item || item.orderId !== order.id) continue
    if (channelFilter && channelFilter !== 'all' && orderChannel(order) !== channelFilter) continue
    if (productFilter && productFilter !== 'all' && item.productId !== productFilter) continue
    const product = productsById.get(item.productId)
    const category = categoryForProduct(product)
    if (categoryFilter && categoryFilter !== 'all' && category !== categoryFilter) continue
    const variant = variantsById.get(ret.variantId)
    const unitCost = resolveSaleCost(product, variant, data.productCostHistory, order.orderDate).purchaseCostMinor
    const refund = Math.max(0, ret.refundAmountMinor)
    const reversal = ret.inspectionResult === 'sellable' ? unitCost * ret.quantity : 0
    returnsMinor += refund
    returnedUnits += ret.quantity
    returnedCogsMinor += reversal
    const categoryRow = categoryAccum.get(category) ?? { orderCount: 0, unitsSold: 0, netSalesMinor: 0 }
    categoryRow.netSalesMinor -= refund
    categoryAccum.set(category, categoryRow)
    const channel = orderChannel(order)
    const channelRow = channelAccum.get(channel) ?? { orderCount: 0, unitsSold: 0, netSalesMinor: 0 }
    channelRow.netSalesMinor -= refund
    channelAccum.set(channel, channelRow)
    const existing = productAccum.get(item.productId) ?? { unitsSold: 0, returnedUnits: 0, returnValueMinor: 0, grossRevenueMinor: 0, discountShareMinor: 0, cogsMinor: 0, variableOtherMinor: 0 }
    existing.returnedUnits += ret.quantity
    existing.returnValueMinor += refund
    existing.cogsMinor -= reversal
    productAccum.set(item.productId, existing)
    const day = ret.createdAt.slice(0, 10)
    const point = dailyMap.get(day) ?? { date: day, netSalesMinor: 0, grossProfitMinor: 0, contributionMinor: 0, orderCount: 0, unitsSold: 0 }
    point.netSalesMinor -= refund
    point.grossProfitMinor -= refund - reversal
    point.contributionMinor -= refund - reversal
    dailyMap.set(day, point)
  }

  for (const movement of data.stockMovements) {
    if (!inDateRange(movement.occurredAt, startDate, endDate)) continue
    if (returnSourceKeys.has(movement.sourceKey)) continue
    // Legacy return movements do not carry channel evidence.
    if (channelFilter && channelFilter !== 'all' && (movement.kind === 'sellable_return' || movement.kind === 'damaged_return')) continue
    if (productFilter && productFilter !== 'all' && movement.productId !== productFilter) continue
    const product = productsById.get(movement.productId)
    if (categoryFilter && categoryFilter !== 'all' && categoryForProduct(product) !== categoryFilter) continue
    if (movement.kind === 'sellable_return') {
      returnedUnits += movement.quantity
      const returnRevenue = (product?.sellingPriceMinor ?? 0) * movement.quantity
      const returnCogs = (product?.purchaseCostMinor ?? 0) * movement.quantity
      returnsMinor += returnRevenue
      returnedCogsMinor += returnCogs
      const categoryEntry = categoryAccum.get(categoryForProduct(product)) ?? { orderCount: 0, unitsSold: 0, netSalesMinor: 0 }
      categoryEntry.netSalesMinor -= returnRevenue
      categoryAccum.set(categoryForProduct(product), categoryEntry)
      const existingProd = productAccum.get(movement.productId)
      if (existingProd) {
        existingProd.returnedUnits += movement.quantity
        existingProd.returnValueMinor += returnRevenue
        existingProd.cogsMinor = Math.max(0, existingProd.cogsMinor - returnCogs)
      }
      const day = movement.occurredAt.slice(0, 10)
      const dayPoint = dailyMap.get(day)
      if (dayPoint) {
        dayPoint.netSalesMinor -= returnRevenue
        dayPoint.grossProfitMinor -= returnRevenue - returnCogs
        dayPoint.contributionMinor -= returnRevenue - returnCogs
      }
    } else if (movement.kind === 'damaged_return' || (movement.kind === 'adjustment' && /damaged|write.?off/i.test(movement.note))) {
      damagedWriteOffMinor += (movement.unitCostMinor ?? product?.purchaseCostMinor ?? 0) * movement.quantity
    }
  }

  const netCogsMinor = cogsMinor - returnedCogsMinor
  const netSalesMinor = grossMerchandiseSalesMinor - discountsMinor - returnsMinor
  const grossProfitMinor = netSalesMinor - netCogsMinor
  const sharedVariableExpensesMinor = data.expenses
    .filter((expense) => expense.currency === 'PKR' && expense.date >= startDate && expense.date <= endDate && ['courier_fee', 'payment_fee', 'return_handling'].includes(expense.category))
    .reduce((sum, expense) => sum + expense.amountMinor, 0)
  const contributionMinor = grossProfitMinor - variableFulfilmentMinor - sharedVariableExpensesMinor
  const fixedExpensesMinor = data.expenses
    .filter((expense) => FIXED_EXPENSE_CATEGORIES.has(expense.category))
    .reduce((sum, expense) => sum + expense.amountMinor, 0)
  const hasOperatingBasis = fixedExpensesMinor > 0 || damagedWriteOffMinor > 0
  const operatingProfitMinor = hasOperatingBasis ? contributionMinor - fixedExpensesMinor - damagedWriteOffMinor : null

  const totalOrderNetBeforeReturns = Math.max(0, grossMerchandiseSalesMinor - discountsMinor)
  const costCoveragePercent = totalOrderNetBeforeReturns > 0
    ? Math.round((costedSalesMinor / totalOrderNetBeforeReturns) * 1000) / 10
    : null

  const netUnitsSold = Math.max(0, grossUnitsSold - returnedUnits)
  const orderCount = activeOrders.length

  const productRows: ProductPerformanceRow[] = data.products.map((product) => {
    const acc = productAccum.get(product.id) ?? {
      unitsSold: 0, returnedUnits: 0, returnValueMinor: 0, grossRevenueMinor: 0, discountShareMinor: 0, cogsMinor: 0, variableOtherMinor: 0,
    }
    const netRevenueMinor = acc.grossRevenueMinor - acc.discountShareMinor - acc.returnValueMinor
    const netUnits = Math.max(0, acc.unitsSold - acc.returnedUnits)
    const totalVariable = acc.cogsMinor + acc.variableOtherMinor
    const totalContributionMinor = netRevenueMinor - totalVariable
    const unitContributionMinor = netUnits > 0
      ? Math.round(totalContributionMinor / netUnits)
      : product.sellingPriceMinor > 0
        ? product.sellingPriceMinor - product.totalVariableCostMinor
        : null
    const contributionMarginPercent = netRevenueMinor > 0 ? (totalContributionMinor / netRevenueMinor) * 100 : null
    const dailyVelocity = netUnits > 0 ? netUnits / dayCount : 0
    const daysOfCover = dailyVelocity > 0 ? Math.round((product.physicalStock / dailyVelocity) * 10) / 10 : null

    return {
      productId: product.id,
      variantId: undefined,
      sku: product.sku,
      name: product.name,
      unitsSold: acc.unitsSold,
      returnedUnits: acc.returnedUnits,
      netUnitsSold: netUnits,
      grossRevenueMinor: acc.grossRevenueMinor,
      netRevenueMinor,
      cogsMinor: acc.cogsMinor,
      totalVariableCostMinor: totalVariable,
      totalContributionMinor,
      unitContributionMinor,
      contributionMarginPercent,
      physicalStock: product.physicalStock,
      reorderLevel: product.reorderLevel,
      daysOfCover,
      isLowStock: product.physicalStock <= product.reorderLevel,
    }
  })

  const channelsTotal = Array.from(channelAccum.values()).reduce((sum, item) => sum + item.netSalesMinor, 0)
  const channels: ChannelMixRow[] = Array.from(channelAccum.entries())
    .map(([channel, item]) => ({
      channel,
      label: labelForChannel(channel),
      orderCount: item.orderCount,
      unitsSold: item.unitsSold,
      netSalesMinor: item.netSalesMinor,
      sharePercent: channelsTotal > 0 ? (item.netSalesMinor / channelsTotal) * 100 : 0,
    }))
    .sort((left, right) => right.netSalesMinor - left.netSalesMinor)

  const categorySalesTotal = Array.from(categoryAccum.values()).reduce((sum, item) => sum + item.netSalesMinor, 0)
  const categories: CategoryMixRow[] = Array.from(categoryAccum.entries())
    .map(([category, item]) => ({
      category,
      label: labelForCategory(category),
      orderCount: item.orderCount,
      unitsSold: item.unitsSold,
      netSalesMinor: item.netSalesMinor,
      sharePercent: categorySalesTotal > 0 ? (item.netSalesMinor / categorySalesTotal) * 100 : 0,
    }))
    .sort((left, right) => right.netSalesMinor - left.netSalesMinor)

  return {
    kpis: {
      grossMerchandiseSalesMinor,
      discountsMinor,
      returnsMinor,
      netSalesMinor,
      cogsMinor: netCogsMinor,
      grossProfitMinor,
      grossMarginPercent: netSalesMinor > 0 ? (grossProfitMinor / netSalesMinor) * 100 : null,
      variableFulfilmentMinor,
      contributionMinor,
      contributionMarginPercent: netSalesMinor > 0 ? (contributionMinor / netSalesMinor) * 100 : null,
      fixedExpensesMinor,
      damagedWriteOffMinor,
      operatingProfitMinor,
      operatingMarginPercent: operatingProfitMinor !== null && netSalesMinor > 0 ? (operatingProfitMinor / netSalesMinor) * 100 : null,
      profitBasisLabel: fixedExpensesMinor > 0
        ? 'Operating profit = contribution − recorded monthly fixed expenses − damaged write-offs'
        : 'Contribution = net sales − COGS − recorded variable/courier costs (no fixed expenses recorded)',
      costCoveragePercent,
      orderCount,
      grossUnitsSold,
      returnedUnits,
      netUnitsSold,
      averageOrderValueMinor: orderCount > 0 ? Math.round(netSalesMinor / orderCount) : null,
    },
    dailyMap,
    productRows,
    channels,
    categories,
  }
}

function buildTrendSeries(
  startDate: string,
  endDate: string,
  dailyMap: Map<string, DailySalesProfitPoint>,
): DailySalesProfitPoint[] {
  const days = diffDaysInclusive(startDate, endDate)
  if (days <= 45) {
    const points: DailySalesProfitPoint[] = []
    for (let index = 0; index < days; index += 1) {
      const date = addDaysIso(startDate, index)
      points.push(dailyMap.get(date) ?? {
        date,
        netSalesMinor: 0,
        grossProfitMinor: 0,
        contributionMinor: 0,
        orderCount: 0,
        unitsSold: 0,
      })
    }
    return points
  }
  return Array.from(dailyMap.values()).sort((left, right) => left.date.localeCompare(right.date))
}

function makeDelta(currentMinor: number | null, previousMinor: number | null): MetricDelta {
  if (currentMinor === null || previousMinor === null) {
    return { currentMinor, previousMinor, changePercent: null }
  }
  if (previousMinor === 0) {
    return { currentMinor, previousMinor, changePercent: currentMinor === 0 ? 0 : null }
  }
  return {
    currentMinor,
    previousMinor,
    changePercent: ((currentMinor - previousMinor) / Math.abs(previousMinor)) * 100,
  }
}

function buildRecentActivity(data: SharedBusinessData): RecentActivityItem[] {
  const items: RecentActivityItem[] = []
  for (const movement of data.stockMovements.slice(-8)) {
    const product = data.products.find((entry) => entry.id === movement.productId)
    items.push({
      id: `act-${movement.id}`,
      at: movement.occurredAt,
      kind: 'stock',
      title: `${movement.kind.replace(/_/g, ' ')} · ${product?.sku ?? movement.productId}`,
      detail: `${movement.quantity} unit(s) · ${movement.note}`,
      path: '/sales-inventory',
    })
  }
  for (const audit of data.matchAuditLog.slice(-6)) {
    items.push({
      id: `act-${audit.id}`,
      at: audit.createdAt,
      kind: 'settlement',
      title: `Reconciliation ${audit.action.replace(/_/g, ' ')}`,
      detail: audit.reason ?? audit.rule ?? 'Match activity recorded',
      path: '/settlements',
    })
  }
  for (const batch of data.importBatches.slice(-4)) {
    items.push({
      id: `act-${batch.id}`,
      at: batch.importedAt,
      kind: 'import',
      title: `Imported ${batch.fileName}`,
      detail: `${batch.acceptedRowCount} accepted, ${batch.rejectedRowCount} rejected`,
      path: '/settlements',
    })
  }
  for (const doc of data.sourceDocuments.slice(-4)) {
    items.push({
      id: `act-${doc.id}`,
      at: doc.updatedAt,
      kind: 'document',
      title: `Document ${doc.name}`,
      detail: `Status: ${doc.status.replace(/_/g, ' ')}`,
      path: '/documents',
    })
  }
  return items.sort((left, right) => right.at.localeCompare(left.at)).slice(0, 8)
}

export function buildShopOverview(
  data: SharedBusinessData,
  filter: ShopOverviewFilter = { preset: '30d', comparePrevious: true },
): ShopOverviewResult {
  const business = data.businessProfiles[0]
  const snapshotDate = business?.snapshotDate || new Date().toISOString().slice(0, 10)
  const window = resolveOverviewWindow(data, filter)

  const current = computePeriodPerformance(
    data,
    window.startDate,
    window.endDate,
    window.dayCount,
    filter.channel,
    filter.productId,
    filter.category,
  )

  const previous = filter.comparePrevious
    ? computePeriodPerformance(
      data,
      window.previousStartDate,
      window.previousEndDate,
      window.dayCount,
      filter.channel,
      filter.productId,
      filter.category,
    )
    : null

  const deltas = previous
    ? {
      netSales: makeDelta(current.kpis.netSalesMinor, previous.kpis.netSalesMinor),
      grossProfit: makeDelta(current.kpis.grossProfitMinor, previous.kpis.grossProfitMinor),
      contribution: makeDelta(current.kpis.contributionMinor, previous.kpis.contributionMinor),
      orderCount: makeDelta(current.kpis.orderCount, previous.kpis.orderCount),
      averageOrderValue: makeDelta(current.kpis.averageOrderValueMinor, previous.kpis.averageOrderValueMinor),
      returns: makeDelta(current.kpis.returnsMinor, previous.kpis.returnsMinor),
    }
    : null

  const activeProducts = data.products.filter((product) =>
    product.active && (!filter.category || filter.category === 'all' || categoryForProduct(product) === filter.category),
  )
  const activeRows = current.productRows.filter((row) => activeProducts.some((product) => product.id === row.productId))

  const topByUnits = [...activeRows].filter((row) => row.netUnitsSold > 0 || row.unitsSold > 0).sort((a, b) => b.unitsSold - a.unitsSold)
  const topByRevenue = [...activeRows].filter((row) => row.netRevenueMinor > 0).sort((a, b) => b.netRevenueMinor - a.netRevenueMinor)
  const topByContribution = [...activeRows].filter((row) => row.unitsSold > 0).sort((a, b) => b.totalContributionMinor - a.totalContributionMinor)
  const highestUnitContribution = [...activeRows]
    .filter((row) => row.unitContributionMinor !== null && (row.unitsSold > 0 || activeRows.length > 0))
    .sort((a, b) => (b.unitContributionMinor ?? 0) - (a.unitContributionMinor ?? 0))[0] ?? null

  const activeVariants = (data.productVariants ?? []).filter((variant) =>
    variant.active && (!filter.category || filter.category === 'all' || activeProducts.some((product) => product.id === variant.productId)),
  )
  const variantLowStockItems: ProductPerformanceRow[] = activeVariants
    .filter((variant) => variant.physicalStock <= variant.reorderLevel)
    .map((variant) => {
      const parent = data.products.find((product) => product.id === variant.productId)
      return {
        productId: variant.productId,
        variantId: variant.id,
        sku: variant.sku,
        name: parent?.name ?? variant.displayName,
        unitsSold: 0,
        returnedUnits: 0,
        netUnitsSold: 0,
        grossRevenueMinor: 0,
        netRevenueMinor: 0,
        cogsMinor: 0,
        totalVariableCostMinor: 0,
        totalContributionMinor: 0,
        unitContributionMinor: null,
        contributionMarginPercent: null,
        physicalStock: variant.physicalStock,
        reorderLevel: variant.reorderLevel,
        daysOfCover: null,
        isLowStock: true,
      }
    })

  const lowStockItems = (activeVariants.length ? variantLowStockItems : activeRows.filter((row) => row.isLowStock))
    .sort((a, b) => a.physicalStock - b.physicalStock)

  const stockHealth: StockHealthSummary = {
    totalActiveProducts: activeVariants.length || activeProducts.length,
    totalSellableUnits: activeVariants.length
      ? activeVariants.reduce((sum, variant) => sum + Math.max(0, variant.physicalStock), 0)
      : activeProducts.reduce((sum, product) => sum + Math.max(0, product.physicalStock), 0),
    totalReservedUnits: activeVariants.length
      ? activeVariants.reduce((sum, variant) => sum + Math.max(0, variant.reservedStock), 0)
      : activeProducts.reduce((sum, product) => sum + Math.max(0, product.reservedStock), 0),
    totalStockValueMinor: activeVariants.length
      ? activeVariants.reduce((sum, variant) => sum + Math.max(0, variant.physicalStock) * variant.purchaseCostMinor, 0)
      : activeProducts.reduce((sum, product) => sum + Math.max(0, product.physicalStock) * product.purchaseCostMinor, 0),
    lowStockItems,
    outOfStockCount: activeVariants.length
      ? activeVariants.filter((variant) => variant.physicalStock <= 0).length
      : activeProducts.filter((product) => product.physicalStock <= 0).length,
    stockoutRiskCount: activeVariants.length
      ? activeVariants.filter((variant) => variant.physicalStock <= variant.reorderLevel).length
      : activeRows.filter((row) => row.daysOfCover !== null && row.daysOfCover <= 14).length,
  }

  const channelKeys = Array.from(new Set(data.orders.map((order) => orderChannel(order))))
  const availableChannels = [
    { value: 'all', label: 'All channels' },
    ...channelKeys.map((value) => ({ value, label: labelForChannel(value) })),
  ]
  const categoryKeys = Array.from(new Set(data.products.map(categoryForProduct)))
    .sort((left, right) => labelForCategory(left).localeCompare(labelForCategory(right)))
  const availableCategories = [
    { value: 'all', label: 'All categories' },
    ...categoryKeys.map((value) => ({ value, label: labelForCategory(value) })),
  ]

  const receivablesAging = buildReceivablesAging(data, snapshotDate)
  const payablesAging = buildPayablesAging(data, snapshotDate)
  const overdueAmount = (report: AgingReport) =>
    report.buckets['0_7'].amountMinor +
    report.buckets['8_15'].amountMinor +
    report.buckets['16_30'].amountMinor +
    report.buckets['30_plus'].amountMinor

  return {
    hasBusiness: Boolean(business),
    businessName: business?.name ?? 'No business workspace',
    snapshotDate,
    window,
    kpis: current.kpis,
    previousKpis: previous?.kpis ?? null,
    deltas,
    trend: buildTrendSeries(window.startDate, window.endDate, current.dailyMap),
    topByUnits,
    topByRevenue,
    topByContribution,
    highestUnitContribution,
    channels: current.channels,
    categories: current.categories,
    stockHealth,
    commandSummary: calculateCommandCentreSummary(data),
    receivablesAging,
    payablesAging,
    receivablesOverdueMinor: overdueAmount(receivablesAging),
    payablesOverdueMinor: overdueAmount(payablesAging),
    documentQueue: {
      total: data.sourceDocuments.length,
      verified: data.sourceDocuments.filter((doc) => doc.status === 'verified').length,
      needsReview: data.sourceDocuments.filter((doc) => doc.status === 'needs_review').length,
      flagged: data.sourceDocuments.filter((doc) => doc.status === 'flagged').length,
    },
    recentActivity: buildRecentActivity(data),
    availableChannels,
    availableCategories,
  }
}

