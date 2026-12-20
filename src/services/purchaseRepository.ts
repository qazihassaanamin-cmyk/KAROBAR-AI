import { allocateLandedCosts, derivePurchaseOrderStatus, validateGoodsReceiptInput } from '../domain/purchasing'
import { computeMovingWeightedAverageCost, syncParentProductFromVariants } from '../domain/catalogue'
import { supplierBillOutstanding } from '../domain/khata'
import { mutateBusinessDataAtomically } from './database'
import type {
  GoodsReceipt,
  GoodsReceiptLine,
  LandedCostAllocation,
  LandedCostAllocationMethod,
  LandedCostCategory,
  LedgerAdjustment,
  ProductLandedCost,
  ProductVariant,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseReturn,
  SharedBusinessData,
  StockBalance,
  SupplierBill,
} from '../types/data'

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`
const now = () => new Date().toISOString()

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) throw new Error(`${label} must be a non-negative whole number.`)
}

function ensureStockBalance(data: SharedBusinessData, variant: ProductVariant, locationId: string): StockBalance {
  data.stockBalances ??= []
  let balance = data.stockBalances.find((item) => item.variantId === variant.id && item.locationId === locationId)
  if (!balance) {
    balance = {
      id: createId('stock-balance'),
      variantId: variant.id,
      productId: variant.productId,
      locationId,
      onHand: 0,
      reserved: 0,
      incoming: 0,
      inTransit: 0,
      damagedQuarantined: 0,
      returnedAwaitingInspection: 0,
      updatedAt: now(),
    }
    data.stockBalances.push(balance)
  }
  return balance
}

function syncVariantStock(data: SharedBusinessData, variant: ProductVariant): void {
  const balances = (data.stockBalances ?? []).filter((item) => item.variantId === variant.id)
  variant.physicalStock = balances.reduce((sum, item) => sum + item.onHand, 0)
  variant.reservedStock = balances.reduce((sum, item) => sum + item.reserved, 0)
}

function syncParentProducts(data: SharedBusinessData, productIds: Set<string>): void {
  for (const productId of productIds) {
    const index = data.products.findIndex((product) => product.id === productId)
    if (index >= 0) {
      data.products[index] = syncParentProductFromVariants(data.products[index], data.productVariants ?? [])
    }
  }
}

function totalLandedCost(variant: ProductVariant): number {
  const costs = variant.landedCost
  if (!costs) return 0
  return (costs.importCostMinor ?? 0) +
    (costs.inboundTransportMinor ?? 0) +
    (costs.storageCostMinor ?? 0) +
    (costs.outboundShippingMinor ?? 0) +
    (costs.codFeeMinor ?? 0) +
    (costs.paymentProcessingFeeMinor ?? 0) +
    (costs.promotionCostMinor ?? 0) +
    (costs.damagedStockLossMinor ?? 0) +
    (costs.otherLandedCostMinor ?? 0)
}

export async function savePurchaseOrder(input: {
  id?: string
  poNumber: string
  supplierId: string
  locationId: string
  orderDate: string
  expectedDate?: string
  currency: 'PKR'
  expectedShippingMinor?: number
  expectedOtherCostMinor?: number
  notes?: string
  lines: Array<{
    variantId: string
    orderedQty: number
    unitCostMinor: number
    discountMinor?: number
  }>
}): Promise<PurchaseOrder> {
  return mutateBusinessDataAtomically(data => {
    data.purchaseOrders ??= []
    data.purchaseOrderLines ??= []
    data.stockBalances ??= []
    const productVariants: ProductVariant[] = data.productVariants ?? []
    data.productVariants = productVariants
    const poNumber = input.poNumber.trim()
    if (!poNumber) throw new Error('Purchase order number is required.')
    if (!data.suppliers.some((supplier) => supplier.id === input.supplierId)) throw new Error('Supplier not found.')
    const location = data.locations?.find((item) => item.id === input.locationId && item.active)
    if (!location) throw new Error('Active stock location not found.')
    if (input.currency !== 'PKR') throw new Error('Purchases currently support PKR only; convert and enter the documented PKR cost manually.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.orderDate) || !Number.isFinite(Date.parse(`${input.orderDate}T00:00:00Z`))) {
      throw new Error('Purchase order date must be valid.')
    }
    if (input.expectedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(input.expectedDate) || !Number.isFinite(Date.parse(`${input.expectedDate}T00:00:00Z`)))) {
      throw new Error('Expected date must be valid.')
    }
    assertNonNegativeInteger(input.expectedShippingMinor ?? 0, 'Expected shipping')
    assertNonNegativeInteger(input.expectedOtherCostMinor ?? 0, 'Expected other costs')
    if (!input.lines.length) throw new Error('Add at least one purchase order line.')

    const existing = input.id ? data.purchaseOrders.find((po) => po.id === input.id) : undefined
    if (input.id && !existing) throw new Error('Purchase order not found.')
    const currentLines = existing
      ? data.purchaseOrderLines.filter((line) => line.purchaseOrderId === existing.id)
      : []
    if (existing?.status === 'cancelled') throw new Error('Cancelled purchase orders cannot be edited.')
    if (existing && data.goodsReceipts?.some((receipt) => receipt.purchaseOrderId === existing.id)) {
      throw new Error('A purchase order with posted receipts cannot be edited. Record a separate purchase order for changes.')
    }
    if (data.purchaseOrders.some((po) => po.id !== existing?.id && po.poNumber.trim().toLowerCase() === poNumber.toLowerCase())) {
      throw new Error('That purchase order number is already in use.')
    }

    const seenVariants = new Set<string>()
    for (const line of input.lines) {
      if (seenVariants.has(line.variantId)) throw new Error('Use one line per variant on a purchase order.')
      seenVariants.add(line.variantId)
      if (!Number.isInteger(line.orderedQty) || line.orderedQty <= 0) throw new Error('Ordered quantities must be positive whole numbers.')
      assertNonNegativeInteger(line.unitCostMinor, 'Unit cost')
      assertNonNegativeInteger(line.discountMinor ?? 0, 'Line discount')
      if ((line.discountMinor ?? 0) > line.unitCostMinor * line.orderedQty) throw new Error('Line discount cannot exceed its line value.')
      if (!productVariants.some((variant) => variant.id === line.variantId && variant.productId)) {
        throw new Error('A selected product variant no longer exists.')
      }
    }

    for (const oldLine of currentLines) {
      const oldVariant = productVariants.find((variant) => variant.id === oldLine.variantId)
      if (!oldVariant) throw new Error('Purchase order contains an unknown variant.')
      const balance = ensureStockBalance(
        data,
        oldVariant,
        existing!.locationId,
      )
      balance.incoming = Math.max(0, balance.incoming - oldLine.orderedQty)
      balance.updatedAt = now()
    }

    const timestamp = now()
    const saved: PurchaseOrder = existing
      ? {
        ...existing,
        poNumber,
        supplierId: input.supplierId,
        locationId: input.locationId,
        orderDate: input.orderDate,
        expectedDate: input.expectedDate,
        expectedShippingMinor: input.expectedShippingMinor ?? 0,
        expectedOtherCostMinor: input.expectedOtherCostMinor ?? 0,
        notes: input.notes?.trim() || undefined,
        status: existing.status === 'draft' ? 'draft' : 'ordered',
        updatedAt: timestamp,
      }
      : {
        id: createId('purchase-order'),
        poNumber,
        supplierId: input.supplierId,
        locationId: input.locationId,
        orderDate: input.orderDate,
        expectedDate: input.expectedDate,
        status: 'ordered',
        currency: input.currency,
        expectedShippingMinor: input.expectedShippingMinor ?? 0,
        expectedOtherCostMinor: input.expectedOtherCostMinor ?? 0,
        notes: input.notes?.trim() || undefined,
        provenance: 'manual',
        createdAt: timestamp,
        updatedAt: timestamp,
      }

    data.purchaseOrderLines = data.purchaseOrderLines.filter((line) => line.purchaseOrderId !== saved.id)
    const newLines: PurchaseOrderLine[] = input.lines.map((line) => {
      const variant = productVariants.find((item) => item.id === line.variantId)!
      const balance = ensureStockBalance(data, variant, location.id)
      balance.incoming += line.orderedQty
      balance.updatedAt = timestamp
      return {
        id: createId('purchase-order-line'),
        purchaseOrderId: saved.id,
        productId: variant.productId,
        variantId: variant.id,
        orderedQty: line.orderedQty,
        receivedQty: 0,
        unitCostMinor: line.unitCostMinor,
        discountMinor: line.discountMinor ?? 0,
      }
    })
    data.purchaseOrderLines.push(...newLines)
    if (existing) {
      data.purchaseOrders = data.purchaseOrders.map((po) => po.id === saved.id ? saved : po)
    } else {
      data.purchaseOrders.push(saved)
    }
    return saved
  })
}

export async function cancelPurchaseOrder(purchaseOrderId: string): Promise<PurchaseOrder> {
  return mutateBusinessDataAtomically(data => {
    const po = data.purchaseOrders?.find((item) => item.id === purchaseOrderId)
    if (!po) throw new Error('Purchase order not found.')
    if (po.status === 'cancelled') return po
    const lines = (data.purchaseOrderLines ?? []).filter((line) => line.purchaseOrderId === po.id)
    for (const line of lines) {
      const variant = data.productVariants?.find((item) => item.id === line.variantId)
      if (!variant) throw new Error('Purchase order contains an unknown variant.')
      const balance = ensureStockBalance(data, variant, po.locationId)
      balance.incoming = Math.max(0, balance.incoming - Math.max(0, line.orderedQty - line.receivedQty))
      balance.updatedAt = now()
    }
    po.status = 'cancelled'
    po.updatedAt = now()
    return po
  })
}

export async function receivePurchaseOrder(input: {
  purchaseOrderId: string
  grnNumber: string
  receivedDate: string
  sourceKey: string
  note?: string
  lines: Array<{
    purchaseOrderLineId: string
    receivedQty: number
    damagedQty?: number
    discrepancyNote?: string
  }>
}): Promise<GoodsReceipt> {
  return mutateBusinessDataAtomically(data => {
    data.goodsReceipts ??= []
    data.goodsReceiptLines ??= []
    data.purchaseOrderLines ??= []
    data.stockBalances ??= []
    const productVariants: ProductVariant[] = data.productVariants ?? []
    data.productVariants = productVariants
    data.stockMovements ??= []
    data.productCostHistory ??= []
    const po = data.purchaseOrders?.find((item) => item.id === input.purchaseOrderId)
    if (!po) throw new Error('Purchase order not found.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.receivedDate) || !Number.isFinite(Date.parse(`${input.receivedDate}T00:00:00Z`))) {
      throw new Error('Goods receipt date must be valid.')
    }
    const poLines = data.purchaseOrderLines.filter((line) => line.purchaseOrderId === po.id)
    const validationLines = input.lines.map((line) => {
      const poLine = poLines.find((item) => item.id === line.purchaseOrderLineId)
      return {
        ...line,
        variantId: poLine?.variantId ?? '',
      }
    })
    validateGoodsReceiptInput({
      po,
      poLines,
      lines: validationLines,
      sourceKey: input.sourceKey,
      grnNumber: input.grnNumber,
      existingReceipts: data.goodsReceipts,
    })

    const location = data.locations?.find((item) => item.id === po.locationId)
    if (!location) throw new Error('Purchase order stock location was not found.')
    const timestamp = now()
    const receipt: GoodsReceipt = {
      id: createId('goods-receipt'),
      grnNumber: input.grnNumber.trim(),
      purchaseOrderId: po.id,
      supplierId: po.supplierId,
      locationId: po.locationId,
      receivedDate: input.receivedDate,
      status: 'confirmed',
      note: input.note?.trim() || undefined,
      sourceKey: input.sourceKey.trim(),
      provenance: 'manual',
      createdAt: timestamp,
    }
    const changedProducts = new Set<string>()
    const receiptLines: GoodsReceiptLine[] = []

    for (const inputLine of input.lines) {
      const poLine = poLines.find((line) => line.id === inputLine.purchaseOrderLineId)!
      const variant = productVariants.find((item) => item.id === poLine.variantId)!
      const balance = ensureStockBalance(data, variant, location.id)
      const previousOnHand = variant.physicalStock
      const damagedQty = inputLine.damagedQty ?? 0
      const netUnitCostMinor = Math.max(
        0,
        Math.round((poLine.unitCostMinor * poLine.orderedQty - poLine.discountMinor) / poLine.orderedQty),
      )
      balance.onHand += inputLine.receivedQty
      balance.damagedQuarantined += damagedQty
      balance.incoming = Math.max(0, balance.incoming - inputLine.receivedQty - damagedQty)
      balance.updatedAt = timestamp
      poLine.receivedQty += inputLine.receivedQty + damagedQty
      if (inputLine.receivedQty > 0) {
        variant.purchaseCostMinor = computeMovingWeightedAverageCost(
          previousOnHand,
          variant.purchaseCostMinor,
          inputLine.receivedQty,
          netUnitCostMinor,
        )
      }
      syncVariantStock(data, variant)
      changedProducts.add(variant.productId)

      receiptLines.push({
        id: createId('goods-receipt-line'),
        goodsReceiptId: receipt.id,
        purchaseOrderLineId: poLine.id,
        productId: variant.productId,
        variantId: variant.id,
        receivedQty: inputLine.receivedQty,
        damagedQty,
        unitCostMinor: netUnitCostMinor,
        allocatedLandedCostMinor: 0,
        landedUnitCostMinor: netUnitCostMinor + totalLandedCost(variant),
        discrepancyNote: inputLine.discrepancyNote?.trim() || undefined,
      })

      if (inputLine.receivedQty > 0) {
        data.stockMovements.push({
          id: createId('stock-receipt'),
          productId: variant.productId,
          variantId: variant.id,
          locationId: location.id,
          unitCostMinor: netUnitCostMinor,
          quantity: inputLine.receivedQty,
          kind: 'purchase_receipt',
          sourceKey: `goods-receipt:${receipt.id}:${poLine.id}:sellable`,
          occurredAt: timestamp,
          note: `Sellable units received on ${receipt.grnNumber}.`,
          provenance: 'manual',
        })
      }
      if (damagedQty > 0) {
        data.stockMovements.push({
          id: createId('stock-receipt-damaged'),
          productId: variant.productId,
          variantId: variant.id,
          locationId: location.id,
          unitCostMinor: netUnitCostMinor,
          quantity: damagedQty,
          kind: 'purchase_receipt_damaged',
          sourceKey: `goods-receipt:${receipt.id}:${poLine.id}:damaged`,
          occurredAt: timestamp,
          note: inputLine.discrepancyNote?.trim() || `Damaged units quarantined on receipt ${receipt.grnNumber}.`,
          provenance: 'manual',
        })
      }

      if (inputLine.receivedQty > 0) {
        data.productCostHistory.push({
          id: createId('cost-history'),
          productId: variant.productId,
          variantId: variant.id,
          goodsReceiptId: receipt.id,
          effectiveDate: input.receivedDate,
          purchaseCostMinor: netUnitCostMinor,
          packagingCostMinor: variant.packagingCostMinor,
          deliveryCostMinor: variant.deliveryCostMinor,
          otherVariableCostMinor: variant.otherVariableCostMinor,
          landedUnitCostMinor: netUnitCostMinor + totalLandedCost(variant),
          landedCost: variant.landedCost,
          currency: 'PKR',
          source: 'manual',
          note: `Received via ${receipt.grnNumber}; moving weighted-average cost updated.`,
        })
      }
    }

    data.goodsReceipts.push(receipt)
    data.goodsReceiptLines.push(...receiptLines)
    po.status = derivePurchaseOrderStatus(poLines, po.status)
    po.updatedAt = timestamp
    syncParentProducts(data, changedProducts)
    return receipt
  })
}

const landedCostComponent: Record<LandedCostCategory, keyof ProductLandedCost> = {
  freight: 'inboundTransportMinor',
  customs: 'importCostMinor',
  insurance: 'otherLandedCostMinor',
  handling: 'otherLandedCostMinor',
  other: 'otherLandedCostMinor',
}

export async function allocateReceiptLandedCost(input: {
  goodsReceiptId: string
  sourceKey: string
  description: string
  category: LandedCostCategory
  amountMinor: number
  method: LandedCostAllocationMethod
  manualAmounts?: Record<string, number>
  supplierBillId?: string
}): Promise<LandedCostAllocation> {
  return mutateBusinessDataAtomically(data => {
    data.landedCostAllocations ??= []
    data.goodsReceiptLines ??= []
    const productVariants: ProductVariant[] = data.productVariants ?? []
    data.productVariants = productVariants
    data.productCostHistory ??= []
    const receipt = data.goodsReceipts?.find((item) => item.id === input.goodsReceiptId)
    if (!receipt) throw new Error('Goods receipt not found.')
    const sourceKey = input.sourceKey.trim()
    if (!sourceKey) throw new Error('Landed cost source key is required.')
    if (data.landedCostAllocations.some((item) => item.sourceKey === sourceKey)) {
      throw new Error('This landed cost source has already been allocated.')
    }
    const componentKey = landedCostComponent[input.category]
    if (data.landedCostAllocations.some((item) =>
      item.goodsReceiptId === receipt.id && landedCostComponent[item.category] === componentKey,
    )) {
      throw new Error(`This landed cost component is already allocated for the receipt. Combine costs for the same component in one allocation.`)
    }
    if (!input.description.trim()) throw new Error('Landed cost description is required.')
    assertNonNegativeInteger(input.amountMinor, 'Landed cost amount')
    if (input.amountMinor <= 0) throw new Error('Landed cost amount must be greater than zero.')
    if (input.supplierBillId) {
      const bill = data.supplierBills.find((item) => item.id === input.supplierBillId)
      if (!bill || bill.supplierId !== receipt.supplierId) throw new Error('Linked supplier bill must belong to this receipt supplier.')
    }

    const receiptLines = data.goodsReceiptLines.filter((line) => line.goodsReceiptId === receipt.id && line.receivedQty > 0)
    if (!receiptLines.length) throw new Error('No sellable received units are available for landed cost allocation.')
    const variantIds = new Set(receiptLines.map((line) => line.variantId))
    const laterInventoryMovement = data.stockMovements.find((movement) =>
      movement.variantId &&
      variantIds.has(movement.variantId) &&
      movement.occurredAt > receipt.createdAt &&
      movement.sourceKey !== sourceKey &&
      (movement.kind === 'dispatch' || (movement.kind === 'purchase_receipt' && !movement.sourceKey.startsWith(`goods-receipt:${receipt.id}:`))),
    )
    if (laterInventoryMovement) {
      throw new Error('Allocate landed costs before selling or receiving more of these variants so weighted-average costs remain traceable.')
    }

    const weights = receiptLines.map((line) => {
      const variant = productVariants.find((item) => item.id === line.variantId)
      return {
        key: line.id,
        receivedQty: line.receivedQty,
        unitCostMinor: line.unitCostMinor,
        weightGrams: variant?.weightGrams,
        manualAmountMinor: input.manualAmounts?.[line.id],
      }
    })
    const allocation = allocateLandedCosts(weights, input.amountMinor, input.method)
    const timestamp = now()
    const record: LandedCostAllocation = {
      id: createId('landed-cost'),
      goodsReceiptId: receipt.id,
      supplierBillId: input.supplierBillId,
      description: input.description.trim(),
      category: input.category,
      amountMinor: input.amountMinor,
      currency: 'PKR',
      method: input.method,
      sourceKey,
      createdAt: timestamp,
    }
    const allocatedByVariant = new Map<string, { amountMinor: number; quantity: number }>()

    for (const line of receiptLines) {
      const amount = allocation[line.id] ?? 0
      line.allocatedLandedCostMinor += amount
      const unitShare = Math.round(amount / line.receivedQty)
      line.landedUnitCostMinor += unitShare
      const costHistory = data.productCostHistory.find(
        (entry) => entry.goodsReceiptId === receipt.id && entry.variantId === line.variantId,
      )
      if (costHistory) {
        costHistory.landedUnitCostMinor = (costHistory.landedUnitCostMinor ?? costHistory.purchaseCostMinor) + unitShare
        const current = costHistory.landedCost ?? {}
        costHistory.landedCost = {
          ...current,
          [componentKey]: (current[componentKey] ?? 0) + unitShare,
        }
      }
      const existing = allocatedByVariant.get(line.variantId) ?? { amountMinor: 0, quantity: 0 }
      existing.amountMinor += amount
      existing.quantity += line.receivedQty
      allocatedByVariant.set(line.variantId, existing)
    }

    for (const [variantId, share] of allocatedByVariant) {
      const variant = productVariants.find((item) => item.id === variantId)!
      const previousUnits = Math.max(0, variant.physicalStock - share.quantity)
      const currentCost = variant.landedCost?.[componentKey] ?? 0
      const receivedUnitCost = Math.round(share.amountMinor / share.quantity)
      variant.landedCost = {
        ...variant.landedCost,
        [componentKey]: computeMovingWeightedAverageCost(previousUnits, currentCost, share.quantity, receivedUnitCost),
      }
      variant.updatedAt = timestamp
    }

    data.landedCostAllocations.push(record)
    const changedProducts = new Set(Array.from(allocatedByVariant.keys()).map((variantId) =>
      productVariants.find((variant) => variant.id === variantId)!.productId,
    ))
    syncParentProducts(data, changedProducts)
    return record
  })
}

export async function recordPurchaseReturn(input: {
  supplierId: string
  goodsReceiptId?: string
  purchaseOrderId?: string
  productId: string
  variantId: string
  locationId: string
  quantity: number
  reason: string
  returnDate: string
  supplierBillId?: string
}): Promise<PurchaseReturn> {
  return mutateBusinessDataAtomically(data => {
    data.purchaseReturns ??= []
    data.ledgerAdjustments ??= []
    data.stockMovements ??= []
    const supplier = data.suppliers.find((item) => item.id === input.supplierId)
    const variant = data.productVariants?.find((item) => item.id === input.variantId)
    const location = data.locations?.find((item) => item.id === input.locationId)
    if (!supplier || !variant || !location) throw new Error('Select an existing supplier, variant and location.')
    if (variant.productId !== input.productId) throw new Error('Product and variant do not match.')
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) throw new Error('Return quantity must be a positive whole number.')
    if (!input.reason.trim()) throw new Error('Return reason is required.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.returnDate) || !Number.isFinite(Date.parse(`${input.returnDate}T00:00:00Z`))) {
      throw new Error('Purchase return date must be valid.')
    }
    const receipt = input.goodsReceiptId ? data.goodsReceipts?.find((item) => item.id === input.goodsReceiptId) : undefined
    if (input.goodsReceiptId && (!receipt || receipt.supplierId !== supplier.id)) {
      throw new Error('Goods receipt must belong to the selected supplier.')
    }
    const po = input.purchaseOrderId ? data.purchaseOrders?.find((item) => item.id === input.purchaseOrderId) : undefined
    if (input.purchaseOrderId && (!po || po.supplierId !== supplier.id)) throw new Error('Purchase order must belong to the selected supplier.')
    const balance = ensureStockBalance(data, variant, location.id)
    if (balance.onHand - balance.reserved < input.quantity) throw new Error('Return quantity exceeds available unreserved stock at this location.')

    const unitCostMinor = variant.purchaseCostMinor + totalLandedCost(variant)
    const totalCreditMinor = unitCostMinor * input.quantity
    let bill: SupplierBill | undefined
    if (input.supplierBillId) {
      bill = data.supplierBills.find((item) => item.id === input.supplierBillId)
      if (!bill || bill.supplierId !== supplier.id) throw new Error('Linked supplier bill was not found.')
      if (totalCreditMinor > supplierBillOutstanding(bill, data.paymentAllocations, data.ledgerAdjustments)) {
        throw new Error('Return credit exceeds the remaining supplier bill balance.')
      }
    }
    balance.onHand -= input.quantity
    balance.updatedAt = now()
    syncVariantStock(data, variant)
    const purchaseReturn: PurchaseReturn = {
      id: createId('purchase-return'),
      supplierId: supplier.id,
      goodsReceiptId: receipt?.id,
      purchaseOrderId: po?.id,
      productId: variant.productId,
      variantId: variant.id,
      locationId: location.id,
      quantity: input.quantity,
      unitCostMinor,
      totalCreditMinor,
      reason: input.reason.trim(),
      returnDate: input.returnDate,
      createdAt: now(),
    }
    const adjustment: LedgerAdjustment = {
      id: createId('ledger-adjustment'),
      partyType: 'supplier',
      partyId: supplier.id,
      kind: 'credit_note',
      amountMinor: totalCreditMinor,
      currency: 'PKR',
      date: input.returnDate,
      reason: `Purchase return: ${input.reason.trim()}`,
      targetBillId: bill?.id,
      provenance: 'manual',
      createdAt: now(),
    }
    data.purchaseReturns.push(purchaseReturn)
    data.ledgerAdjustments.push(adjustment)
    data.stockMovements.push({
      id: createId('stock-purchase-return'),
      productId: variant.productId,
      variantId: variant.id,
      locationId: location.id,
      unitCostMinor,
      quantity: input.quantity,
      kind: 'purchase_return',
      sourceKey: `purchase-return:${purchaseReturn.id}`,
      occurredAt: now(),
      note: `Returned to supplier ${supplier.name}: ${input.reason.trim()}`,
      provenance: 'manual',
    })
    const parentIndex = data.products.findIndex((product) => product.id === variant.productId)
    if (parentIndex >= 0) {
      data.products[parentIndex] = syncParentProductFromVariants(data.products[parentIndex], data.productVariants ?? [])
    }
    return purchaseReturn
  })
}


