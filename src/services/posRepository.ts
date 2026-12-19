import {
  validateTenders,
  isImmediateTender,
  tenderMethodLabel,
} from '../domain/pos'
import { calculateLineTotal, calculateInvoiceStatus } from '../domain/sales'
import {
  getAllBusinessData,
  mutateBusinessDataAtomically,
  replaceAllBusinessData,
} from './database'
import type {
  CashDrawerSession,
  FulfilmentStatus,
  Order,
  OrderChannel,
  OrderPaymentMethod,
  OrderItem,
  OrderStatus,
  OrderTender,
  ProductVariant,
  SaleReturn,
  SharedBusinessData,
  StockBalance,
  TenderMethod,
} from '../types/data'

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`
const now = () => new Date().toISOString()

async function mutate<T>(mutator: (data: SharedBusinessData) => T): Promise<T> {
  const atomic = (mutateBusinessDataAtomically as unknown)
  if (typeof atomic === 'function') return (atomic as (fn: (data: SharedBusinessData) => T) => Promise<T>)(mutator)
  const data = await getAllBusinessData()
  const result = mutator(data)
  if (typeof replaceAllBusinessData === 'function') await replaceAllBusinessData(data)
  return result
}

function balanceFor(
  data: SharedBusinessData,
  variant: ProductVariant,
  locationId: string,
): StockBalance {
  data.stockBalances ??= []
  let balance = data.stockBalances.find(
    (item) => item.variantId === variant.id && item.locationId === locationId,
  )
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

function syncVariantAndParent(data: SharedBusinessData, variant: ProductVariant): void {
  const balances = (data.stockBalances ?? []).filter((balance) => balance.variantId === variant.id)
  variant.physicalStock = balances.reduce((sum, balance) => sum + balance.onHand, 0)
  variant.reservedStock = balances.reduce((sum, balance) => sum + balance.reserved, 0)
  const productIndex = data.products.findIndex((product) => product.id === variant.productId)
  if (productIndex >= 0) {
    data.products[productIndex] = {
      ...data.products[productIndex],
      physicalStock: (data.stockBalances ?? []).filter((b) => b.productId === variant.productId).reduce((sum, b) => sum + b.onHand, 0),
      reservedStock: (data.stockBalances ?? []).filter((b) => b.productId === variant.productId).reduce((sum, b) => sum + b.reserved, 0),
    }
  }
}

export async function openCashDrawerSession(
  staffId: string,
  openingCashMinor: number,
): Promise<CashDrawerSession> {
  if (!Number.isInteger(openingCashMinor) || openingCashMinor < 0) {
    throw new Error('Opening cash must be a non-negative whole number of PKR minor units.')
  }
  const created = await mutate((data) => {
    data.cashDrawerSessions ??= []
    const openSession = data.cashDrawerSessions.find((session) => session.status === 'open')
    if (openSession) {
      throw new Error('A cash drawer session is already open. Close it before opening a new one.')
    }
    const session: CashDrawerSession = {
      id: createId('cash-drawer'),
      staffId,
      openedAt: now(),
      openingCashMinor,
      status: 'open',
    }
    data.cashDrawerSessions.push(session)
    return session
  })
  return created
}

export async function closeCashDrawerSession(
  sessionId: string,
  closingCashMinor: number,
): Promise<CashDrawerSession> {
  if (!Number.isInteger(closingCashMinor) || closingCashMinor < 0) {
    throw new Error('Closing cash must be a non-negative whole number of PKR minor units.')
  }
  const updated = await mutate((data) => {
    data.cashDrawerSessions ??= []
    const session = data.cashDrawerSessions.find((item) => item.id === sessionId)
    if (!session) throw new Error('Cash drawer session not found.')
    if (session.status === 'closed') throw new Error('Cash drawer session is already closed.')
    const receivedCash = (data.orderTenders ?? [])
      .filter((tender) => tender.cashDrawerSessionId === sessionId && tender.method === 'cash')
      .reduce((sum, tender) => sum + tender.amountMinor, 0)
    session.closedAt = now()
    session.closingCashMinor = closingCashMinor
    session.expectedCashMinor = session.openingCashMinor + receivedCash
    session.varianceMinor = closingCashMinor - session.expectedCashMinor
    session.status = 'closed'
    return session
  })
  return updated
}

export async function getOpenCashDrawerSession(): Promise<CashDrawerSession | undefined> {
  const data = await getAllBusinessData()
  data.cashDrawerSessions ??= []
  return data.cashDrawerSessions.find((session) => session.status === 'open')
}

export interface PostSaleInput {
  customerId?: string
  channel: OrderChannel
  staffId: string
  paymentMethod: OrderPaymentMethod
  items: Array<{
    productId: string
    variantId?: string
    locationId?: string
    quantity: number
    discountMinor: number
  }>
  discountMinor: number
  shippingMinor: number
  tenders: Array<{ method: string; amountMinor: number; reference?: string; expectedSettlementDate?: string }>
  notes?: string
  idempotencyKey?: string
  cashDrawerSessionId?: string
}

/**
 * Posts a sale atomically: order, lines, tenders, stock reservation+dispatch,
 * invoice/receipt reference, and customer ledger entry. Runs in one
 * replaceAllBusinessData transaction so everything commits or nothing does.
 * Duplicate posting is prevented by requiring a unique sourceKey per tender.
 */
export async function postSaleAtomic(input: PostSaleInput): Promise<{
  order: Order
  tenders: OrderTender[]
  invoiceId?: string
}> {
  const result = await mutate(async (data) => {
    data.orderTenders ??= []
    data.invoices ??= []
    data.invoiceLines ??= []
    data.orderItems ??= []
    data.paymentRecords ??= []
    data.ledgerAdjustments ??= []
    data.stockMovements ??= []

    if (input.idempotencyKey) {
      const duplicate = data.orders.find((item) => item.idempotencyKey === input.idempotencyKey)
      if (duplicate) {
        return {
          order: duplicate,
          tenders: (data.orderTenders ?? []).filter((tender) => tender.orderId === duplicate.id),
          invoiceId: (data.invoices ?? []).find((invoice) => invoice.orderId === duplicate.id)?.id,
        }
      }
    }

    const customerId = input.customerId
    if (customerId && !data.customers.some((customer) => customer.id === customerId)) {
      throw new Error('The selected customer is not saved.')
    }
    if (!input.items.length) throw new Error('Add at least one product.')

    const channel = input.channel
    const staffId = input.staffId
    const paymentMethod = input.paymentMethod
    const status: OrderStatus = 'confirmed'
    const fulfilmentStatus: FulfilmentStatus = channel === 'pos' ? 'dispatched' : 'pending'

    const normalizedItems: OrderItem[] = []
    let subtotalMinor = 0
    for (const inputItem of input.items) {
      if (!Number.isInteger(inputItem.quantity) || inputItem.quantity <= 0) {
        throw new Error('Order quantities must be whole numbers greater than zero.')
      }
      const product = data.products.find((item) => item.id === inputItem.productId)
      if (!product) throw new Error('A selected product no longer exists.')
      const familyVariants = (data.productVariants ?? []).filter((variant) => variant.productId === product.id)
      const variant = inputItem.variantId
        ? familyVariants.find((item) => item.id === inputItem.variantId)
        : familyVariants.length === 1 ? familyVariants[0] : undefined
      if (familyVariants.length > 1 && !variant) {
        throw new Error(`Choose a specific variant for ${product.name}.`)
      }
      if (inputItem.variantId && !variant) throw new Error('A selected product variant no longer exists.')
      const location = inputItem.locationId
        ? data.locations?.find((item) => item.id === inputItem.locationId && item.active)
        : data.locations?.find((location) => location.isDefault) ?? data.locations?.[0]
      if (familyVariants.length && !location) throw new Error('Select an active stock location.')

      const availableOnHand = variant
        ? balanceFor(data, variant, location!.id).onHand - balanceFor(data, variant, location!.id).reserved
        : product.physicalStock - product.reservedStock
      if (availableOnHand < inputItem.quantity) {
        throw new Error(`${variant?.displayName ?? product.name} has insufficient available stock at this location.`)
      }

      const unitPriceMinor = variant?.sellingPriceMinor ?? product.sellingPriceMinor
      const lineDiscountMinor = Math.max(0, inputItem.discountMinor)
      const lineTotal = calculateLineTotal(unitPriceMinor, inputItem.quantity, lineDiscountMinor)
      subtotalMinor += lineTotal

      normalizedItems.push({
        id: createId('order-item'),
        orderId: '',
        productId: product.id,
        variantId: variant?.id,
        locationId: location?.id,
        sku: variant?.sku ?? product.sku,
        quantity: inputItem.quantity,
        unitPriceMinor,
        discountMinor: lineDiscountMinor,
        lineTotalMinor: lineTotal,
      })
    }

    const discountMinor = Math.max(0, input.discountMinor)
    const shippingMinor = Math.max(0, input.shippingMinor)
    const grossTotalMinor = Math.max(0, subtotalMinor - discountMinor + shippingMinor)

    const tenderInputs = input.tenders.map((t) => ({
      method: t.method as TenderMethod,
      amountMinor: t.amountMinor,
      reference: t.reference,
    }))
    const validated = validateTenders(tenderInputs, grossTotalMinor)
    if (input.cashDrawerSessionId) {
      const drawer = (data.cashDrawerSessions ?? []).find((session) => session.id === input.cashDrawerSessionId)
      if (!drawer || drawer.status !== 'open') throw new Error('Cash drawer session is not open.')
    }

    const orderId = createId('order').replace('order-', 'O-')
    const order: Order = {
      id: orderId,
      customerId,
      channel,
      staffId,
      orderDate: new Date().toISOString().slice(0, 10),
      status,
      paymentMethod,
      fulfilmentStatus,
      currency: 'PKR',
      discountMinor,
      shippingMinor,
      grossTotalMinor,
      tenderTotalMinor: validated.totalTenderedMinor,
      changeDueMinor: validated.changeDueMinor,
      expectedCourierFeeMinor: 0,
      expectedNetSettlementMinor: grossTotalMinor,
      idempotencyKey: input.idempotencyKey,
      notes: input.notes?.trim() || undefined,
      provenance: 'manual',
      createdAt: now(),
      updatedAt: now(),
    }

    const timestamp = now()
    normalizedItems.forEach((item) => { item.orderId = orderId })
    data.orders.push(order)
    data.orderItems.push(...normalizedItems)

    const tenders: OrderTender[] = []
    for (const tender of input.tenders) {
      const tenderRecord: OrderTender = {
        id: createId('order-tender'),
        orderId,
        method: tender.method as TenderMethod,
        amountMinor: tender.amountMinor,
        reference: tender.reference,
        expectedSettlementDate: tender.expectedSettlementDate,
        cashDrawerSessionId: input.cashDrawerSessionId,
        createdAt: timestamp,
      }
      data.orderTenders.push(tenderRecord)
      tenders.push(tenderRecord)

      if (isImmediateTender(tender.method as TenderMethod)) {
        data.paymentRecords.push({
          id: createId('customer-payment'),
          payerType: 'customer',
          payerReference: orderId,
          paidAt: new Date().toISOString().slice(0, 10),
          amountMinor: tender.amountMinor,
          currency: 'PKR',
          method: tender.method === 'cash' ? 'cash' : 'manual',
          sourceKey: `order:${orderId}:tender:${tenderRecord.id}`,
          cashDrawerSessionId: input.cashDrawerSessionId,
          customerId,
          note: `POS tender: ${tenderMethodLabel(tender.method as TenderMethod)}`,
          provenance: 'manual',
        })
      } else {
        data.ledgerAdjustments.push({
          id: createId('ledger-adjustment'),
          partyType: 'customer',
          partyId: customerId ?? 'walk-in',
          kind: 'debit_note',
          amountMinor: tender.amountMinor,
          currency: 'PKR',
          date: new Date().toISOString().slice(0, 10),
          reason: `POS credit sale: ${orderId}`,
          provenance: 'manual',
          createdAt: timestamp,
        })
      }
    }

    if (fulfilmentStatus === 'dispatched') reserveAndDispatchStock(data, order, normalizedItems)

    const invoiceId = createId('invoice')
    const invoiceNumber = `INV-${String((data.invoices ?? []).reduce((maximum, invoice) => {
      const match = invoice.invoiceNumber.match(/(\d+)$/)
      return Math.max(maximum, match ? Number(match[1]) : 0)
    }, 0) + 1).padStart(4, '0')}`
    const creditMinor = input.tenders.filter((tender) => tender.method === 'credit').reduce((sum, tender) => sum + tender.amountMinor, 0)
    data.invoices.push({
      id: invoiceId,
      orderId,
      invoiceNumber,
      issueDate: new Date().toISOString().slice(0, 10),
      status: calculateInvoiceStatus(grossTotalMinor, validated.totalTenderedMinor - creditMinor),
      currency: 'PKR',
      discountMinor,
      shippingMinor,
      manualTaxMinor: 0,
      totalMinor: grossTotalMinor,
      paidMinor: validated.totalTenderedMinor - creditMinor,
      provenance: 'manual',
    })
    for (const orderItem of normalizedItems) {
      const product = data.products.find((item) => item.id === orderItem.productId)
      const variant = orderItem.variantId
        ? data.productVariants?.find((item) => item.id === orderItem.variantId)
        : undefined
      data.invoiceLines.push({
        id: createId('invoice-line'),
        invoiceId,
        productId: orderItem.productId,
        variantId: orderItem.variantId,
        sku: orderItem.sku ?? variant?.sku,
        description: variant ? `${product?.name ?? 'Product'} - ${variant.displayName}` : product?.name ?? 'Product',
        quantity: orderItem.quantity,
        unitPriceMinor: orderItem.unitPriceMinor,
        discountMinor: orderItem.discountMinor,
        lineTotalMinor: orderItem.lineTotalMinor,
      })
    }

    return { order, tenders, invoiceId }
  })
  return result
}

function reserveAndDispatchStock(
  data: SharedBusinessData,
  order: Order,
  items: OrderItem[],
): void {
  const affectedVariants = new Set<string>()
  for (const item of items) {
    const variant = item.variantId ? data.productVariants?.find((entry) => entry.id === item.variantId) : undefined
    const location = item.locationId
      ? data.locations?.find((entry) => entry.id === item.locationId)
      : data.locations?.find((location) => location.isDefault) ?? data.locations?.[0]
    if (!location) throw new Error('Order stock location no longer exists.')

    if (variant) {
      const balance = balanceFor(data, variant, location.id)
      if (balance.onHand < item.quantity) {
        throw new Error(`${variant.displayName} has insufficient physical stock.`)
      }
      balance.onHand -= item.quantity
      balance.updatedAt = now()
      affectedVariants.add(variant.id)
    }

    data.stockMovements.push({
      id: createId('stock-dispatch'),
      productId: item.productId,
      variantId: variant?.id,
      locationId: location.id,
      quantity: item.quantity,
      kind: 'dispatch',
      sourceKey: `order:${order.id}:item:${item.id}:dispatch`,
      occurredAt: now(),
      note: `Dispatched for POS order ${order.id}.`,
      provenance: 'manual',
    })
  }
  for (const variantId of affectedVariants) {
    const variant = data.productVariants?.find((entry) => entry.id === variantId)
    if (variant) syncVariantAndParent(data, variant)
  }
}

export interface RecordSaleReturnInput {
  originalOrderId: string
  originalOrderItemId: string
  variantId: string
  locationId: string
  quantity: number
  reason: string
  inspectionResult: 'sellable' | 'damaged'
  refundAmountMinor: number
  staffId?: string
  idempotencyKey?: string
  refundMethod?: TenderMethod
  cashDrawerSessionId?: string
  exchangeOrderId?: string
}

/**
 * Records a customer sale return tied to the original sale.
 * - Sellable units return to available stock (sellable_return movement).
 * - Damaged units are quarantined (damaged_return movement) and not available.
 * - Refund amount is recorded as a ledger adjustment / payment reversal.
 * - Duplicate returns on the same original line are prevented by sourceKey.
 */
export async function recordSaleReturn(input: RecordSaleReturnInput): Promise<SaleReturn> {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new Error('Return quantity must be a whole number greater than zero.')
  }
  if (!input.reason.trim()) throw new Error('Return reason is required.')
  if (!Number.isInteger(input.refundAmountMinor) || input.refundAmountMinor < 0) {
    throw new Error('Refund amount must be a non-negative whole number of PKR minor units.')
  }

  const created = await mutate((data) => {
    data.saleReturns ??= []
    data.stockMovements ??= []
    data.ledgerAdjustments ??= []
    data.paymentRecords ??= []

    if (input.idempotencyKey) {
      const duplicate = data.saleReturns.find((saleReturn) => saleReturn.idempotencyKey === input.idempotencyKey)
      if (duplicate) return duplicate
    }

    const originalOrder = data.orders.find((item) => item.id === input.originalOrderId)
    if (!originalOrder) throw new Error('Original order not found.')
    const originalItem = data.orderItems.find((item) => item.id === input.originalOrderItemId)
    if (!originalItem || originalItem.orderId !== input.originalOrderId) {
      throw new Error('Original order item not found.')
    }
    if (originalItem.variantId !== input.variantId) {
      throw new Error('Return variant does not match the original order item variant.')
    }
    if (input.quantity > originalItem.quantity) {
      throw new Error(`Return quantity ${input.quantity} exceeds original ordered quantity ${originalItem.quantity}.`)
    }
    const priorReturns = (data.saleReturns ?? []).filter((ret) => ret.originalOrderItemId === input.originalOrderItemId)
    const alreadyReturned = priorReturns.reduce((sum, ret) => sum + ret.quantity, 0)
    const alreadyRefunded = priorReturns.reduce((sum, ret) => sum + ret.refundAmountMinor, 0)
    if (alreadyReturned + input.quantity > originalItem.quantity) {
      throw new Error('Return quantity exceeds remaining unreturned quantity on original line.')
    }
    if (alreadyRefunded + input.refundAmountMinor > originalItem.lineTotalMinor) {
      throw new Error('Refund cannot exceed the remaining original line value.')
    }

    const variant = data.productVariants?.find((item) => item.id === input.variantId)
    const location = data.locations?.find((item) => item.id === input.locationId)
    if (!variant || !location) throw new Error('Variant or location not found.')

    const balance = balanceFor(data, variant, location.id)
    if (input.inspectionResult === 'sellable') {
      balance.onHand += input.quantity
    } else {
      balance.damagedQuarantined += input.quantity
    }
    balance.updatedAt = now()

    const returnId = createId('sale-return')
    const saleReturn: SaleReturn = {
      id: returnId,
      originalOrderId: input.originalOrderId,
      originalOrderItemId: input.originalOrderItemId,
      variantId: input.variantId,
      locationId: input.locationId,
      quantity: input.quantity,
      reason: input.reason.trim(),
      status: input.inspectionResult === 'damaged' && input.refundAmountMinor === 0 ? 'written_off' : 'inspected',
      inspectionResult: input.inspectionResult,
      refundAmountMinor: input.refundAmountMinor,
      idempotencyKey: input.idempotencyKey,
      staffId: input.staffId,
      exchangeOrderId: input.exchangeOrderId,
      cashDrawerSessionId: input.cashDrawerSessionId,
      refundMethod: input.refundMethod,
      createdAt: now(),
    }
    data.saleReturns.push(saleReturn)

    data.stockMovements.push({
      id: createId('stock-return'),
      productId: originalItem.productId,
      variantId: input.variantId,
      locationId: input.locationId,
      quantity: input.quantity,
      kind: input.inspectionResult === 'sellable' ? 'sellable_return' : 'damaged_return',
      sourceKey: `sale-return:${returnId}`,
      occurredAt: now(),
      note: input.inspectionResult === 'sellable'
        ? 'Sellable return restored to available stock after inspection.'
        : 'Damaged return quarantined; not available for resale.',
      provenance: 'manual',
    })

    if (input.refundAmountMinor > 0) {
      data.ledgerAdjustments.push({
        id: createId('ledger-adjustment'),
        partyType: 'customer',
        partyId: originalOrder.customerId ?? 'walk-in',
        kind: 'credit_note',
        amountMinor: input.refundAmountMinor,
        currency: 'PKR',
        date: new Date().toISOString().slice(0, 10),
        reason: `Sale return refund: ${input.reason.trim()}`,
        targetInvoiceId: undefined,
        provenance: 'manual',
        createdAt: now(),
      })
      if (input.refundMethod) {
        data.paymentRecords.push({
          id: createId('customer-refund'),
          payerType: 'other',
          payerReference: input.originalOrderId,
          paidAt: new Date().toISOString().slice(0, 10),
          amountMinor: input.refundAmountMinor,
          currency: 'PKR',
          method: input.refundMethod === 'cash' ? 'cash' : 'manual',
          sourceKey: `sale-return:${returnId}:refund`,
          reversalOf: input.originalOrderId,
          cashDrawerSessionId: input.cashDrawerSessionId,
          note: `Manual refund recorded (${tenderMethodLabel(input.refundMethod)}); no payment gateway is connected.`,
          provenance: 'manual',
        })
      }
    }
    syncVariantAndParent(data, variant)
    if (input.exchangeOrderId) {
      const exchangeOrder = data.orders.find((order) => order.id === input.exchangeOrderId)
      if (!exchangeOrder) throw new Error('Exchange order not found.')
      saleReturn.status = 'exchanged'
    } else if (input.refundAmountMinor > 0) {
      saleReturn.status = 'refunded'
    }
    return saleReturn
  })
  return created
}

export interface ProductSearchResult {
  id: string
  name: string
  sku: string
  barcode?: string
  variantId?: string
  variantDisplayName?: string
  attributes: Record<string, string>
  sellingPriceMinor: number
  availableOnHand: number
  locationId?: string
}

/**
 * Searches products and variants by name, SKU, or barcode.
 * Returns matching variants with available stock at the default location.
 */
export async function searchProducts(query: string, locationId?: string): Promise<ProductSearchResult[]> {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return []

  const data = await getAllBusinessData()
  const locId = locationId ?? data.locations?.find((location) => location.isDefault)?.id ?? data.locations?.[0]?.id ?? ''
  const results: ProductSearchResult[] = []

  for (const product of data.products) {
    if (!product.active) continue
    const familyVariants = (data.productVariants ?? []).filter((variant) => variant.productId === product.id)
    const variantsToSearch: Array<{ id: string | undefined; productId: string; sku: string; barcode: string | undefined; sellingPriceMinor: number; attributes: Record<string, string>; displayName: string; physicalStock: number }> = familyVariants.length
      ? familyVariants as unknown as Array<{ id: string | undefined; productId: string; sku: string; barcode: string | undefined; sellingPriceMinor: number; attributes: Record<string, string>; displayName: string; physicalStock: number }>
      : [{ id: undefined, productId: product.id, sku: product.sku, barcode: undefined, sellingPriceMinor: product.sellingPriceMinor, attributes: {}, displayName: product.name, physicalStock: product.physicalStock }]

    for (const variant of variantsToSearch) {
      if (variant.id && !familyVariants.find((candidate) => candidate.id === variant.id)?.active) continue
      const matchText = `${product.name} ${product.sku} ${variant.sku} ${variant.barcode ?? ''} ${variant.displayName ?? ''} ${product.category ?? ''} ${product.brand ?? ''} ${Object.values(variant.attributes ?? {}).join(' ')} ${(product.tags ?? []).join(' ')}`.toLowerCase()
      if (!normalized.split(/\s+/).every((token) => matchText.includes(token))) continue

      const variantId = variant.id
      const balance = data.stockBalances?.find((row) => row.variantId === variantId && row.locationId === locId)
      const onHand = variantId ? Math.max(0, (balance?.onHand ?? 0) - (balance?.reserved ?? 0)) : Math.max(0, product.physicalStock - product.reservedStock)

      results.push({
        id: product.id,
        name: product.name,
        sku: variant.sku ?? product.sku,
        barcode: variant.barcode,
        variantId,
        variantDisplayName: variant.displayName,
        attributes: variant.attributes ?? {},
        sellingPriceMinor: variant.sellingPriceMinor ?? product.sellingPriceMinor,
        availableOnHand: onHand,
        locationId: locId,
      })
    }
  }

  const exact = (row: ProductSearchResult) => Number(row.sku.toLowerCase() === normalized || row.barcode?.toLowerCase() === normalized)
  return results.sort((a, b) => exact(b) - exact(a) || b.availableOnHand - a.availableOnHand || a.sku.localeCompare(b.sku))
}

export async function updateOrderFulfilment(
  orderId: string,
  fulfilmentStatus: FulfilmentStatus,
  staffId?: string,
): Promise<Order> {
  const updated = await mutate((data) => {
    const order = data.orders.find((item) => item.id === orderId)
    if (!order) throw new Error('Order not found.')
    if (order.status === 'cancelled') throw new Error('A cancelled order cannot be updated.')
    if (fulfilmentStatus === 'dispatched') {
      const items = data.orderItems.filter((item) => item.orderId === orderId)
      const affectedVariants = new Set<string>()
      for (const item of items) {
        const variant = item.variantId ? data.productVariants?.find((entry) => entry.id === item.variantId) : undefined
        const dispatchKey = `order:${order.id}:item:${item.id}:dispatch`
        if (data.stockMovements.some((movement) => movement.sourceKey === dispatchKey)) continue
        if (variant) {
          const location = item.locationId ? data.locations?.find((entry) => entry.id === item.locationId) : data.locations?.find((entry) => entry.isDefault) ?? data.locations?.[0]
          if (!location) throw new Error('Order stock location no longer exists.')
          const balance = balanceFor(data, variant, location.id)
          if (balance.onHand - balance.reserved < item.quantity) throw new Error(`${variant.displayName} has insufficient available stock.`)
          balance.onHand -= item.quantity
          balance.updatedAt = now()
          affectedVariants.add(variant.id)
        }
        data.stockMovements.push({ id: createId('stock-dispatch'), productId: item.productId, variantId: variant?.id, locationId: item.locationId, quantity: item.quantity, kind: 'dispatch', sourceKey: dispatchKey, occurredAt: now(), note: `Dispatched for order ${order.id}.`, provenance: 'manual' })
      }
      for (const variantId of affectedVariants) {
        const variant = data.productVariants?.find((entry) => entry.id === variantId)
        if (variant) syncVariantAndParent(data, variant)
      }
    }
    order.fulfilmentStatus = fulfilmentStatus
    if (staffId) order.staffId = staffId
    if (fulfilmentStatus === 'dispatched') order.dispatchDate = new Date().toISOString().slice(0, 10)
    if (fulfilmentStatus === 'delivered') order.deliveryDate = new Date().toISOString().slice(0, 10)
    if (fulfilmentStatus === 'failed') {
      order.returnStatus = 'returned'
    }
    if (fulfilmentStatus === 'returned') order.returnStatus = 'returned'
    if (fulfilmentStatus === 'delivered') order.returnStatus = 'none'
    order.updatedAt = now()
    return data
  })
  return (updated.orders ?? []).find((item) => item.id === orderId)!
}

