import { orderChannel } from '../domain/orderChannels'
import type { SharedBusinessData } from '../types/data'

export const KAROBAR_SCORE_METHOD_VERSION = '1.0.0'

export interface ShopProfitBridge {
  currency: 'PKR'
  grossSalesMinor: number
  discountsMinor: number
  returnsMinor: number
  netSalesMinor: number
  cogsMinor: number
  grossProfitMinor: number
  packagingMinor: number
  courierPaymentFeesMinor: number
  courierFeesMinor: number
  paymentFeesMinor: number
  otherVariableMinor: number
  returnHandlingMinor: number
  damagedWriteOffMinor: number
  contributionMinor: number
  fixedCostsMinor: number
  operatingProfitMinor: number
  actualCostCoveragePercent: number | null
  estimatedCostSalesMinor: number
  byParentProduct: Array<{ id: string; label: string; netSalesMinor: number; cogsMinor: number; contributionMinor: number; costBasis: 'actual' | 'estimated' | 'mixed' }>
  bySku: Array<{ id: string; label: string; netSalesMinor: number; cogsMinor: number; contributionMinor: number; costBasis: 'actual' | 'estimated' | 'mixed' }>
  byCategory: Array<{ id: string; label: string; netSalesMinor: number; cogsMinor: number; contributionMinor: number; costBasis: 'actual' | 'estimated' | 'mixed' }>
  byChannel: Array<{ id: string; label: string; netSalesMinor: number; cogsMinor: number; contributionMinor: number; costBasis: 'actual' | 'estimated' | 'mixed' }>
  caveats: string[]
}

const amount = (value: number | undefined) => Number.isSafeInteger(value) && (value ?? 0) > 0 ? value! : 0
interface MutableProfitRow { id: string; label: string; netSalesMinor: number; cogsMinor: number; contributionMinor: number; actualSalesMinor: number; estimatedSalesMinor: number }
const addTo = (map: Map<string, MutableProfitRow>, id: string, label: string, netSalesMinor: number, cogsMinor: number, contributionMinor: number, actual: boolean) => {
  const row = map.get(id) ?? { id, label, netSalesMinor: 0, cogsMinor: 0, contributionMinor: 0, actualSalesMinor: 0, estimatedSalesMinor: 0 }
  row.netSalesMinor += netSalesMinor
  row.cogsMinor += cogsMinor
  row.contributionMinor += contributionMinor
  if (actual) row.actualSalesMinor += netSalesMinor
  else row.estimatedSalesMinor += netSalesMinor
  map.set(id, row)
}

function summarize(map: Map<string, { id: string; label: string; netSalesMinor: number; cogsMinor: number; contributionMinor: number; actualSalesMinor: number; estimatedSalesMinor: number }>) {
  return [...map.values()].map(({ actualSalesMinor, estimatedSalesMinor, ...row }) => ({
    ...row,
    costBasis: actualSalesMinor > 0 && estimatedSalesMinor > 0 ? 'mixed' as const : actualSalesMinor > 0 ? 'actual' as const : 'estimated' as const,
  })).sort((a, b) => b.netSalesMinor - a.netSalesMinor)
}

/** Actual-period sales bridge derived from the shared order/return/stock/cost records. */
export function calculateShopProfitBridge(data: SharedBusinessData, options: { startDate?: string; endDate?: string } = {}): ShopProfitBridge {
  const orders = new Map(data.orders.filter((order) => order.status !== 'draft' && order.status !== 'cancelled' && order.fulfilmentStatus !== 'failed' && order.fulfilmentStatus !== 'cancelled' && (!options.startDate || order.orderDate >= options.startDate) && (!options.endDate || order.orderDate <= options.endDate)).map((order) => [order.id, order]))
  const returns = (data.saleReturns ?? []).filter((item) => ['refunded', 'exchanged', 'written_off'].includes(item.status))
  const returnByOrderItem = new Map<string, number>()
  for (const item of returns) returnByOrderItem.set(item.originalOrderItemId, (returnByOrderItem.get(item.originalOrderItemId) ?? 0) + item.quantity)
  const orderDiscountShare = new Map<string, number>()
  for (const order of orders.values()) {
    const items = data.orderItems.filter((item) => item.orderId === order.id)
    const basis = items.reduce((sum, item) => sum + Math.max(0, item.unitPriceMinor * item.quantity - item.discountMinor), 0)
    for (const item of items) {
      const share = basis > 0 ? Math.round(amount(order.discountMinor) * Math.max(0, item.unitPriceMinor * item.quantity - item.discountMinor) / basis) : 0
      orderDiscountShare.set(item.id, share)
    }
  }
  const productById = new Map(data.products.map((product) => [product.id, product]))
  const variantById = new Map((data.productVariants ?? []).map((variant) => [variant.id, variant]))
  const parentRows = new Map()
  const skuRows = new Map()
  const categoryRows = new Map()
  const channelRows = new Map()
  let grossSalesMinor = 0
  let discountsMinor = 0
  let returnsMinor = 0
  let cogsMinor = 0
  let packagingMinor = 0
  let otherVariableMinor = 0
  let soldSalesMinor = 0
  let actualCostSalesMinor = 0
  let estimatedCostSalesMinor = 0
  const dispatchedMovements = new Map<string, number>()
  for (const movement of data.stockMovements.filter((item) => item.kind === 'dispatch')) dispatchedMovements.set(movement.sourceKey.replace(/:dispatch$/, ''), movement.unitCostMinor ?? 0)

  for (const item of data.orderItems) {
    const order = orders.get(item.orderId)
    if (!order) continue
    const gross = amount(item.unitPriceMinor) * Math.max(0, item.quantity)
    const discount = amount(item.discountMinor) + (orderDiscountShare.get(item.id) ?? 0)
    const returnedQty = Math.min(item.quantity, returnByOrderItem.get(item.id) ?? 0)
    const refundForItem = returns.filter((record) => record.originalOrderItemId === item.id).reduce((sum, record) => sum + amount(record.refundAmountMinor), 0)
    const retainedQty = Math.max(0, item.quantity - returnedQty)
    const netSales = Math.max(0, gross - discount)
    const parent = productById.get(item.productId)
    const variant = item.variantId ? variantById.get(item.variantId) : undefined
    const saleCost = dispatchedMovements.get(`order:${order.id}:item:${item.id}`)
    const history = data.productCostHistory.filter((record) => (record.variantId ?? record.productId) === (item.variantId ?? item.productId) && record.effectiveDate <= order.orderDate).sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0]
    const unitCost = saleCost || history?.landedUnitCostMinor || variant?.landedCost?.importCostMinor || variant?.purchaseCostMinor || parent?.purchaseCostMinor || 0
    const actualCost = (saleCost ?? 0) > 0 || Boolean(history?.landedUnitCostMinor)
    const cogs = unitCost * retainedQty
    const packaging = (variant?.packagingCostMinor ?? parent?.packagingCostMinor ?? 0) * item.quantity
    otherVariableMinor += (variant?.otherVariableCostMinor ?? parent?.otherVariableCostMinor ?? 0) * retainedQty
    grossSalesMinor += gross
    discountsMinor += discount
    returnsMinor += refundForItem
    soldSalesMinor += netSales
    cogsMinor += cogs
    packagingMinor += packaging
    if (actualCost) actualCostSalesMinor += netSales
    else estimatedCostSalesMinor += netSales
    const lineNetSales = Math.max(0, netSales - refundForItem)
    const contribution = lineNetSales - cogs - packaging
    const key = item.variantId ?? item.productId
    addTo(parentRows, item.productId, parent?.name ?? item.productId, lineNetSales, cogs, contribution, actualCost)
    addTo(skuRows, key, item.sku ?? variant?.sku ?? parent?.sku ?? key, lineNetSales, cogs, contribution, actualCost)
    const category = parent?.category || 'Uncategorised'
    addTo(categoryRows, category, category, lineNetSales, cogs, contribution, actualCost)
    addTo(channelRows, orderChannel(order), orderChannel(order), lineNetSales, cogs, contribution, actualCost)
  }
  const netSalesMinor = Math.max(0, soldSalesMinor - returnsMinor)
  const grossProfitMinor = netSalesMinor - cogsMinor
  const periodExpenses = data.expenses.filter((expense) => expense.currency === 'PKR' && (!options.startDate || expense.date >= options.startDate) && (!options.endDate || expense.date <= options.endDate))
  const fixedExpenses = periodExpenses.filter((expense) => ['rent', 'salaries', 'utilities', 'other_fixed', 'advertising'].includes(expense.category))
  const fixedCostsMinor = fixedExpenses.reduce((sum, expense) => sum + amount(expense.amountMinor), 0)
  const recordedCourierFees = periodExpenses.filter((expense) => expense.category === 'courier_fee').reduce((sum, expense) => sum + amount(expense.amountMinor), 0)
  const recordedPaymentFees = periodExpenses.filter((expense) => expense.category === 'payment_fee').reduce((sum, expense) => sum + amount(expense.amountMinor), 0)
  const recordedReturnHandling = periodExpenses.filter((expense) => expense.category === 'return_handling').reduce((sum, expense) => sum + amount(expense.amountMinor), 0)
  const courierFeesMinor = data.courierSettlementLines.filter((line) => line.orderId && orders.has(line.orderId) && typeof line.actualCourierFeeMinor === 'number').reduce((sum, line) => sum + amount(line.actualCourierFeeMinor), 0) + recordedCourierFees
  const paymentFeesMinor = recordedPaymentFees
  const courierPaymentFeesMinor = courierFeesMinor + paymentFeesMinor
  const returnHandlingMinor = recordedReturnHandling
  const damagedWriteOffMinor = returns.filter((item) => item.inspectionResult === 'damaged').reduce((sum, item) => {
    const variant = variantById.get(item.variantId)
    const product = variant ? productById.get(variant.productId) : undefined
    return sum + (variant?.purchaseCostMinor ?? product?.purchaseCostMinor ?? 0) * item.quantity
  }, 0)
  const returnedDamageSources = new Set(returns.filter((item) => item.inspectionResult === 'damaged').map((item) => `sale-return:${item.id}`))
  const additionalDamagedWriteOffMinor = data.stockMovements.filter((movement) => (movement.kind === 'damaged_return' || (movement.kind === 'adjustment' && /damaged|write.?off/i.test(movement.note))) && !returnedDamageSources.has(movement.sourceKey)).reduce((sum, movement) => {
    const variant = movement.variantId ? variantById.get(movement.variantId) : undefined
    const product = productById.get(movement.productId)
    return sum + amount(movement.unitCostMinor ?? variant?.purchaseCostMinor ?? product?.purchaseCostMinor) * movement.quantity
  }, 0)
  const totalDamagedWriteOffMinor = damagedWriteOffMinor + additionalDamagedWriteOffMinor
  // Processing fees are unavailable as actual records in the current model; do not infer them from tender totals.
  const contributionMinor = netSalesMinor - cogsMinor - packagingMinor - courierPaymentFeesMinor - returnHandlingMinor - otherVariableMinor
  const actualCostCoveragePercent = soldSalesMinor > 0 ? actualCostSalesMinor / soldSalesMinor * 100 : null
  return {
    currency: 'PKR', grossSalesMinor, discountsMinor, returnsMinor, netSalesMinor, cogsMinor, grossProfitMinor,
    packagingMinor, courierPaymentFeesMinor, courierFeesMinor, paymentFeesMinor, otherVariableMinor, returnHandlingMinor, damagedWriteOffMinor: totalDamagedWriteOffMinor,
    contributionMinor, fixedCostsMinor, operatingProfitMinor: contributionMinor - fixedCostsMinor - totalDamagedWriteOffMinor,
    actualCostCoveragePercent, estimatedCostSalesMinor,
    byParentProduct: summarize(parentRows), bySku: summarize(skuRows), byCategory: summarize(categoryRows), byChannel: summarize(channelRows),
    caveats: [
      'COGS uses a sale-time movement or dated landed-cost history when available; otherwise current recorded product cost is an estimate.',
      'Order-level discounts are allocated to lines by post-line-discount revenue. Refunds reduce net sales; damaged returns are separately shown as write-offs.',
      'Courier/payment fees and return handling use explicit settlement fee fields or categorized PKR expense rows; missing costs are not invented.',
      'Fixed costs include recorded PKR expense rows in the selected date range. An expense with no record is not inferred.',
    ],
  }
}

/** Returns recurring dates within a bounded horizon without writing generated obligations. */
export function recurringDates(startDate: string, endDate: string, frequency: string, customIntervalDays?: number): string[] {
  const dates: string[] = []
  let cursor = startDate
  for (let guard = 0; cursor <= endDate && guard < 400; guard += 1) {
    dates.push(cursor)
    const date = new Date(`${cursor}T00:00:00Z`)
    if (frequency === 'weekly') date.setUTCDate(date.getUTCDate() + 7)
    else if (frequency === 'quarterly') date.setUTCMonth(date.getUTCMonth() + 3)
    else if (frequency === 'yearly') date.setUTCFullYear(date.getUTCFullYear() + 1)
    else if (frequency === 'custom') date.setUTCDate(date.getUTCDate() + Math.max(1, customIntervalDays ?? 1))
    else date.setUTCMonth(date.getUTCMonth() + 1)
    cursor = date.toISOString().slice(0, 10)
  }
  return dates
}

