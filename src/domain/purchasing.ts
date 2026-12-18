import type {
  GoodsReceipt,
  LandedCostAllocationMethod,
  Order,
  OrderItem,
  ProductVariant,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderStatus,
} from '../types/data'

export interface LandedAllocationInputLine {
  key: string
  receivedQty: number
  unitCostMinor: number
  weightGrams?: number
  manualAmountMinor?: number
}

/**
 * Allocates extra landed costs (freight, customs, insurance, handling) across
 * received lines using exact integer minor units with floor + remainder to last
 * eligible line so sum(allocated) === totalExtraMinor.
 */
export function allocateLandedCosts(
  lines: LandedAllocationInputLine[],
  totalExtraMinor: number,
  method: LandedCostAllocationMethod,
): Record<string, number> {
  const result: Record<string, number> = {}
  if (!Number.isInteger(totalExtraMinor) || totalExtraMinor < 0) {
    throw new Error('Landed cost must be a non-negative whole number of PKR minor units.')
  }
  for (const line of lines) {
    if (!line.key || Object.prototype.hasOwnProperty.call(result, line.key)) {
      throw new Error('Landed cost lines must have unique non-empty keys.')
    }
    if (!Number.isInteger(line.receivedQty) || line.receivedQty < 0) {
      throw new Error('Received quantities must be non-negative whole numbers.')
    }
    if (!Number.isInteger(line.unitCostMinor) || line.unitCostMinor < 0) {
      throw new Error('Unit costs must be non-negative whole PKR minor-unit amounts.')
    }
    if (line.manualAmountMinor !== undefined && (!Number.isInteger(line.manualAmountMinor) || line.manualAmountMinor < 0)) {
      throw new Error('Manual landed cost amounts must be non-negative whole PKR minor units.')
    }
    result[line.key] = 0
  }
  if (totalExtraMinor === 0) return result
  if (!lines.length) throw new Error('Add received lines before allocating landed cost.')

  if (method === 'manual') {
    const manualSum = lines.reduce((sum, line) => sum + (line.manualAmountMinor ?? 0), 0)
    if (manualSum !== totalExtraMinor) {
      throw new Error(`Manual landed cost allocations (${manualSum}) must sum to ${totalExtraMinor}.`)
    }
    for (const line of lines) {
      result[line.key] = line.manualAmountMinor ?? 0
    }
    return result
  }

  const eligible = lines.filter((line) => line.receivedQty > 0)
  if (!eligible.length) throw new Error('At least one received line is required to allocate landed cost.')

  const weights = eligible.map((line) => {
    if (method === 'by_quantity') return line.receivedQty
    if (method === 'by_weight') return line.receivedQty * Math.max(1, line.weightGrams ?? 1)
    return Math.max(1, line.receivedQty * Math.max(1, line.unitCostMinor))
  })
  const totalWeight = weights.reduce((sum, w) => sum + w, 0)
  if (totalWeight <= 0) throw new Error('Could not calculate landed cost allocation weights.')

  let allocatedSoFar = 0
  eligible.forEach((line, index) => {
    if (index === eligible.length - 1) {
      result[line.key] = Math.max(0, totalExtraMinor - allocatedSoFar)
    } else {
      const share = Math.floor((totalExtraMinor * weights[index]) / totalWeight)
      result[line.key] = share
      allocatedSoFar += share
    }
  })

  return result
}

export interface ReceiptValidationLine {
  purchaseOrderLineId: string
  variantId: string
  receivedQty: number
  damagedQty?: number
  allowOverReceipt?: boolean
}

export function validateGoodsReceiptInput(input: {
  po: PurchaseOrder
  poLines: PurchaseOrderLine[]
  lines: ReceiptValidationLine[]
  sourceKey: string
  grnNumber: string
  existingReceipts: GoodsReceipt[]
}): void {
  const grnNumber = input.grnNumber.trim()
  const sourceKey = input.sourceKey.trim()
  if (!grnNumber) throw new Error('Goods received note number is required.')
  if (!sourceKey) throw new Error('Goods receipt source key is required.')
  if (input.po.status === 'cancelled') {
    throw new Error('Cannot receive stock against a cancelled purchase order.')
  }
  if (
    input.existingReceipts.some(
      (receipt) =>
        receipt.sourceKey === sourceKey ||
        receipt.grnNumber.toLowerCase() === grnNumber.toLowerCase(),
    )
  ) {
    throw new Error(`Goods receipt "${input.grnNumber}" (or sourceKey) has already been posted.`)
  }
  if (!input.lines.length) {
    throw new Error('Add at least one received line item.')
  }

  let totalPositive = 0
  const quantitiesByLine = new Map<string, number>()
  for (const line of input.lines) {
    const poLine = input.poLines.find((entry) => entry.id === line.purchaseOrderLineId)
    if (!poLine) throw new Error('Purchase order line not found.')
    if (poLine.variantId !== line.variantId) throw new Error('Received variant does not match the purchase order line.')
    if (!Number.isInteger(line.receivedQty) || line.receivedQty < 0) {
      throw new Error('Received quantity must be a non-negative whole number.')
    }
    const damaged = line.damagedQty ?? 0
    if (!Number.isInteger(damaged) || damaged < 0) {
      throw new Error('Damaged quantity must be a non-negative whole number.')
    }
    totalPositive += line.receivedQty + damaged
    quantitiesByLine.set(line.purchaseOrderLineId, (quantitiesByLine.get(line.purchaseOrderLineId) ?? 0) + line.receivedQty + damaged)
  }

  for (const [purchaseOrderLineId, quantity] of quantitiesByLine) {
    const poLine = input.poLines.find((entry) => entry.id === purchaseOrderLineId)!
    const remaining = Math.max(0, poLine.orderedQty - poLine.receivedQty)
    const linesForPurchaseOrderLine = input.lines.filter((line) => line.purchaseOrderLineId === purchaseOrderLineId)
    if (!linesForPurchaseOrderLine.some((line) => line.allowOverReceipt) && quantity > remaining) {
      throw new Error(
        `Received + damaged quantity (${quantity}) exceeds remaining open PO quantity (${remaining}).`,
      )
    }
  }

  if (totalPositive <= 0) {
    throw new Error('Receive at least one unit to post a goods receipt.')
  }
}

export function derivePurchaseOrderStatus(
  poLines: PurchaseOrderLine[],
  currentStatus: PurchaseOrderStatus,
): PurchaseOrderStatus {
  if (currentStatus === 'cancelled') return 'cancelled'
  const totalOrdered = poLines.reduce((sum, line) => sum + line.orderedQty, 0)
  const totalReceived = poLines.reduce((sum, line) => sum + line.receivedQty, 0)
  if (totalReceived <= 0) return currentStatus === 'draft' ? 'draft' : 'ordered'
  if (totalReceived >= totalOrdered) return 'received'
  return 'partially_received'
}

export interface ReorderSuggestion {
  variantId: string
  productId: string
  sku: string
  variantName: string
  physicalStock: number
  reorderLevel: number
  incomingQty: number
  dailyVelocity: number
  daysOfCover: number | null
  suggestedReorderQty: number
  preferredSupplierId?: string
}

export function calculateReorderSuggestions(input: {
  variants: ProductVariant[]
  orders: Order[]
  orderItems: OrderItem[]
  poLines: PurchaseOrderLine[]
  purchaseOrders: PurchaseOrder[]
  windowDays?: number
  leadTimeDays?: number
  safetyDays?: number
}): ReorderSuggestion[] {
  const windowDays = Math.max(1, input.windowDays ?? 30)
  const leadTimeDays = Math.max(1, input.leadTimeDays ?? 7)
  const safetyDays = Math.max(0, input.safetyDays ?? 7)

  const openPoIds = new Set(
    input.purchaseOrders
      .filter((po) => po.status === 'ordered' || po.status === 'partially_received')
      .map((po) => po.id),
  )

  const incomingByVariant = new Map<string, number>()
  for (const line of input.poLines) {
    if (!openPoIds.has(line.purchaseOrderId)) continue
    const openQty = Math.max(0, line.orderedQty - line.receivedQty)
    incomingByVariant.set(line.variantId, (incomingByVariant.get(line.variantId) ?? 0) + openQty)
  }

  const activeOrderIds = new Set(
    input.orders
      .filter((order) => order.status !== 'cancelled' && order.status !== 'draft')
      .map((order) => order.id),
  )
  const soldByVariant = new Map<string, number>()
  for (const item of input.orderItems) {
    if (!activeOrderIds.has(item.orderId)) continue
    const key = item.variantId ?? `variant-${item.productId}`
    soldByVariant.set(key, (soldByVariant.get(key) ?? 0) + item.quantity)
  }

  return input.variants
    .filter((variant) => variant.active)
    .map((variant) => {
      const incomingQty = incomingByVariant.get(variant.id) ?? 0
      const soldQty = soldByVariant.get(variant.id) ?? 0
      const dailyVelocity = soldQty / windowDays
      const daysOfCover = dailyVelocity > 0 ? Math.round((variant.physicalStock / dailyVelocity) * 10) / 10 : null
      const targetStock = Math.max(
        variant.reorderLevel * 2,
        Math.ceil(dailyVelocity * (leadTimeDays + safetyDays)),
      )
      const projectedPosition = variant.physicalStock + incomingQty
      const needsReorder = variant.physicalStock <= variant.reorderLevel || (daysOfCover !== null && daysOfCover <= leadTimeDays)
      const suggestedReorderQty = needsReorder ? Math.max(0, targetStock - projectedPosition) : 0

      return {
        variantId: variant.id,
        productId: variant.productId,
        sku: variant.sku,
        variantName: variant.displayName,
        physicalStock: variant.physicalStock,
        reorderLevel: variant.reorderLevel,
        incomingQty,
        dailyVelocity: Math.round(dailyVelocity * 100) / 100,
        daysOfCover,
        suggestedReorderQty,
        preferredSupplierId: variant.preferredSupplierId,
      }
    })
    .filter((item) => item.physicalStock <= item.reorderLevel || item.suggestedReorderQty > 0)
    .sort((a, b) => a.physicalStock - b.physicalStock)
}
