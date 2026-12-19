import { mutateBusinessDataAtomically } from './database'
import type { BusinessProfile, Customer, FulfilmentStatus, Invoice, Location, Order, OrderChannel, OrderPaymentMethod, OrderStatus, OrderItem, Product, ProductVariant, SharedBusinessData, StockBalance } from '../types/data'
import { calculateLineTotal, calculateOrderSubtotal, calculateInvoiceStatus, canDeleteProduct } from '../domain/sales'
import { syncParentProductFromVariants } from '../domain/catalogue'

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`
const now = () => new Date().toISOString()

async function mutate(mutator: (data: SharedBusinessData) => void): Promise<void> {
  await mutateBusinessDataAtomically(mutator)
}

function defaultLocation(data: SharedBusinessData): Location | undefined {
  return data.locations?.find((location) => location.isDefault) ?? data.locations?.[0]
}

function balanceFor(data: SharedBusinessData, variant: ProductVariant, locationId: string): StockBalance {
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

function syncVariantAndParent(data: SharedBusinessData, variant: ProductVariant): void {
  const balances = (data.stockBalances ?? []).filter((balance) => balance.variantId === variant.id)
  variant.physicalStock = balances.reduce((sum, balance) => sum + balance.onHand, 0)
  variant.reservedStock = balances.reduce((sum, balance) => sum + balance.reserved, 0)
  const productIndex = data.products.findIndex((product) => product.id === variant.productId)
  if (productIndex >= 0) {
    data.products[productIndex] = syncParentProductFromVariants(data.products[productIndex], data.productVariants ?? [])
  }
}

export function rupeesToMinor(amount: number): number {
  return Math.round(amount * 100)
}

export async function saveProduct(product: Omit<Product, 'id' | 'updatedAt' | 'totalVariableCostMinor' | 'provenance'> & { id?: string }): Promise<Product> {
  let saved: Product
  await mutate((data) => {
    const totalVariableCostMinor = product.purchaseCostMinor + product.packagingCostMinor + product.deliveryCostMinor + product.otherVariableCostMinor
    const existing = product.id ? data.products.find((item) => item.id === product.id) : undefined
    saved = existing
      ? { ...existing, ...product, id: existing.id, totalVariableCostMinor, updatedAt: now(), provenance: existing.provenance }
      : { ...product, id: product.id ?? createId('product'), totalVariableCostMinor, openingStock: product.physicalStock, reservedStock: 0, provenance: 'manual', updatedAt: now() }

    if (saved.sku.trim() === '' || saved.name.trim() === '') throw new Error('Product name and SKU are required.')
    if (data.products.some((item) => item.id !== saved.id && item.sku.toLowerCase() === saved.sku.toLowerCase())) throw new Error('That SKU is already used.')

    if (existing) {
      const familyVariants = (data.productVariants ?? []).filter((variant) => variant.productId === saved.id)
      if (familyVariants.length > 1) {
        throw new Error('Edit variants in the product catalogue; this form only supports single-variant products.')
      }
      if (familyVariants.length === 1) {
        const variant = familyVariants[0]
        const location = defaultLocation(data)
        if (!location) throw new Error('A stock location is required before editing product stock.')
        const balance = balanceFor(data, variant, location.id)
        const otherLocationStock = (data.stockBalances ?? [])
          .filter((item) => item.variantId === variant.id && item.locationId !== location.id)
          .reduce((sum, item) => sum + item.onHand, 0)
        const targetDefaultStock = saved.physicalStock - otherLocationStock
        if (!Number.isInteger(targetDefaultStock) || targetDefaultStock < balance.reserved) {
          throw new Error('Physical stock cannot be lower than stock held at other locations or reserved units.')
        }
        const stockDifference = targetDefaultStock - balance.onHand
        const costChanged = variant.purchaseCostMinor !== saved.purchaseCostMinor ||
          variant.packagingCostMinor !== saved.packagingCostMinor ||
          variant.deliveryCostMinor !== saved.deliveryCostMinor ||
          variant.otherVariableCostMinor !== saved.otherVariableCostMinor
        Object.assign(variant, {
          sku: saved.sku.trim().toUpperCase(),
          displayName: 'Default',
          sellingPriceMinor: saved.sellingPriceMinor,
          purchaseCostMinor: saved.purchaseCostMinor,
          packagingCostMinor: saved.packagingCostMinor,
          deliveryCostMinor: saved.deliveryCostMinor,
          otherVariableCostMinor: saved.otherVariableCostMinor,
          reorderLevel: saved.reorderLevel,
          active: saved.active,
          updatedAt: now(),
        })
        balance.onHand = targetDefaultStock
        balance.updatedAt = now()
        if (stockDifference !== 0) {
          data.stockMovements.push({
            id: createId('stock-adjustment'),
            productId: saved.id,
            variantId: variant.id,
            locationId: location.id,
            quantity: Math.abs(stockDifference),
            kind: 'adjustment',
            sourceKey: `product:${saved.id}:stock-edit:${saved.updatedAt}`,
            occurredAt: now(),
            provenance: 'manual',
            note: stockDifference > 0 ? `Physical stock adjusted upward by ${stockDifference}.` : `Physical stock adjusted downward by ${Math.abs(stockDifference)}.`,
          })
        }
        if (costChanged) {
          data.productCostHistory.push({
            id: createId('cost-history'),
            productId: saved.id,
            variantId: variant.id,
            effectiveDate: now().slice(0, 10),
            purchaseCostMinor: variant.purchaseCostMinor,
            packagingCostMinor: variant.packagingCostMinor,
            deliveryCostMinor: variant.deliveryCostMinor,
            otherVariableCostMinor: variant.otherVariableCostMinor,
            landedUnitCostMinor: variant.purchaseCostMinor +
              (variant.landedCost?.importCostMinor ?? 0) +
              (variant.landedCost?.inboundTransportMinor ?? 0) +
              (variant.landedCost?.otherLandedCostMinor ?? 0),
            landedCost: variant.landedCost,
            currency: 'PKR',
            source: 'manual',
            note: 'Single-variant product cost updated.',
          })
        }
        data.productVariants = (data.productVariants ?? []).map((item) => item.id === variant.id ? variant : item)
      }
    }

    if (existing) data.products = data.products.map((item) => item.id === existing.id ? saved : item)
    else {
      data.products.push(saved)
      if (saved.physicalStock > 0) {
        data.stockMovements.push({
          id: createId('stock-adjustment'), productId: saved.id, quantity: saved.physicalStock,
          kind: 'adjustment', sourceKey: `product:${saved.id}:opening-stock`, occurredAt: now(),
          provenance: 'manual', note: 'Initial physical stock entered when the product was created.',
        })
      }
    }
    const updatedVariant = (data.productVariants ?? []).find((variant) => variant.productId === saved.id)
    if (updatedVariant && existing) syncVariantAndParent(data, updatedVariant)
  })
  return saved!
}

export async function deleteProduct(productId: string): Promise<void> {
  await mutate((data) => {
    if (!canDeleteProduct(productId, data)) throw new Error('This product is linked to an order, invoice or stock movement. It cannot be deleted safely.')
    const variantIds = new Set((data.productVariants ?? []).filter((variant) => variant.productId === productId).map((variant) => variant.id))
    if ((data.stockBalances ?? []).some((balance) => variantIds.has(balance.variantId) && (
      balance.onHand !== 0 || balance.reserved !== 0 || balance.incoming !== 0 || balance.damagedQuarantined !== 0
    ))) {
      throw new Error('This product has stock or open purchase quantities and cannot be deleted safely.')
    }
    data.products = data.products.filter((product) => product.id !== productId)
    data.productVariants = (data.productVariants ?? []).filter((variant) => variant.productId !== productId)
    data.stockBalances = (data.stockBalances ?? []).filter((balance) => !variantIds.has(balance.variantId))
    data.productCostHistory = data.productCostHistory.filter((entry) => entry.productId !== productId)
  })
}

export async function createEmptyBusiness(name: string, businessType = 'business', replaceDemo = false): Promise<BusinessProfile> {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Business name is required.')
  let created: BusinessProfile
  await mutate((data) => {
    if (replaceDemo && data.businessProfiles.length === 1 && data.businessProfiles[0].provenance === 'demo') {
      for (const records of Object.values(data)) if (Array.isArray(records)) records.length = 0
    }
    if (data.businessProfiles.length) {
      throw new Error('A business already exists in this workspace. Restore a backup or reset to replace it.')
    }
    const timestamp = now()
    created = {
      id: createId('business'),
      name: trimmed,
      countryCode: 'PK',
      baseCurrency: 'PKR',
      businessType: businessType.trim() || 'business',
      snapshotDate: timestamp.slice(0, 10),
      provenance: 'manual',
      createdAt: timestamp,
      updatedAt: timestamp,
    }
    data.businessProfiles.push(created)
  })
  return created!
}

export async function saveCustomer(customer: Omit<Customer, 'id' | 'countryCode' | 'provenance' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<Customer> {
  let saved: Customer
  await mutate((data) => {
    if (!customer.displayName.trim()) throw new Error('Customer name is required.')
    const existing = customer.id ? data.customers.find((item) => item.id === customer.id) : undefined
    saved = existing
      ? { ...existing, displayName: customer.displayName.trim(), phone: customer.phone?.trim() || undefined, email: customer.email?.trim() || undefined, updatedAt: now() }
      : { id: createId('customer'), displayName: customer.displayName.trim(), phone: customer.phone?.trim() || undefined, email: customer.email?.trim() || undefined, countryCode: 'PK', provenance: 'manual', createdAt: now(), updatedAt: now() }

    if (existing) data.customers = data.customers.map((item) => item.id === existing.id ? saved : item)
    else data.customers.push(saved)
  })
  return saved!
}

export interface OrderDraftItem {
  productId: string
  variantId?: string
  locationId?: string
  quantity: number
  discountMinor: number
}

export interface OrderDraft {
  customerId?: string
  channel?: OrderChannel
  staffId?: string
  paymentMethod?: OrderPaymentMethod
  notes?: string
  items: OrderDraftItem[]
  discountMinor: number
  shippingMinor: number
  status?: OrderStatus
  fulfilmentStatus?: FulfilmentStatus
}

export async function createOrder(input: OrderDraft): Promise<Order> {
  let created: Order
  await mutate((data) => {
    const customerId = input.customerId
    if (!customerId) throw new Error('Select a customer.')
    if (!data.customers.some((customer) => customer.id === customerId)) throw new Error('The selected customer is not saved.')
    if (!input.items.length) throw new Error('Add at least one product.')

    const channel = input.channel ?? 'pos'
    const staffId = input.staffId
    const paymentMethod = input.paymentMethod ?? 'cod'
    const status = input.status ?? 'draft'
    const fulfilmentStatus = input.fulfilmentStatus ?? 'pending'

    const normalizedItems: OrderItem[] = []
    for (const inputItem of input.items) {
      if (!Number.isInteger(inputItem.quantity) || inputItem.quantity <= 0) throw new Error('Order quantities must be whole numbers greater than zero.')
      const product = data.products.find((item) => item.id === inputItem.productId)
      if (!product) throw new Error('A selected product no longer exists.')
      const familyVariants = (data.productVariants ?? []).filter((variant) => variant.productId === product.id)
      const variant = inputItem.variantId
        ? familyVariants.find((item) => item.id === inputItem.variantId)
        : familyVariants.length === 1 ? familyVariants[0] : undefined
      if (familyVariants.length > 1 && !variant) throw new Error(`Choose a specific variant for ${product.name}.`)
      if (inputItem.variantId && !variant) throw new Error('A selected product variant no longer exists.')
      const location = inputItem.locationId
        ? data.locations?.find((item) => item.id === inputItem.locationId && item.active)
        : defaultLocation(data)
      if (familyVariants.length && !location) throw new Error('Select an active stock location.')
      if (status === 'confirmed') {
        const available = variant
          ? balanceFor(data, variant, location!.id).onHand - balanceFor(data, variant, location!.id).reserved
          : product.physicalStock - product.reservedStock
        if (available < inputItem.quantity) throw new Error(`${variant?.displayName ?? product.name} has insufficient available stock at this location.`)
      }
      const unitPriceMinor = variant?.sellingPriceMinor ?? product.sellingPriceMinor
      const lineDiscountMinor = Math.max(0, inputItem.discountMinor)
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
        lineTotalMinor: calculateLineTotal(unitPriceMinor, inputItem.quantity, lineDiscountMinor),
      })
    }

    const orderId = createId('order').replace('order-', 'O-')
    const subtotal = calculateOrderSubtotal(normalizedItems)
    const grossTotalMinor = Math.max(0, subtotal - Math.max(0, input.discountMinor) + Math.max(0, input.shippingMinor))
    created = {
      id: orderId,
      customerId,
      channel,
      staffId,
      notes: input.notes?.trim() || undefined,
      orderDate: new Date().toISOString().slice(0, 10),
      status,
      paymentMethod,
      fulfilmentStatus,
      currency: 'PKR',
      discountMinor: Math.max(0, input.discountMinor),
      shippingMinor: Math.max(0, input.shippingMinor),
      grossTotalMinor,
      tenderTotalMinor: 0,
      changeDueMinor: 0,
      expectedCourierFeeMinor: 0,
      expectedNetSettlementMinor: grossTotalMinor,
      provenance: 'manual',
      createdAt: now(),
      updatedAt: now(),
    }

    normalizedItems.forEach((item) => { item.orderId = orderId })
    data.orders.push(created)
    data.orderItems.push(...normalizedItems)

    if (status === 'confirmed') reserveOrderStock(data, created, normalizedItems)
  })
  return created!
}

function reserveOrderStock(data: SharedBusinessData, order: Order, items: OrderItem[]): void {
  const affectedVariants = new Set<string>()
  for (const item of items) {
    const product = data.products.find((entry) => entry.id === item.productId)
    if (!product) throw new Error('A selected product no longer exists.')
    const variant = item.variantId ? data.productVariants?.find((entry) => entry.id === item.variantId) : undefined
    const sourceKey = `order:${order.id}:item:${item.id}:reservation`
    const existing = data.stockMovements.find((movement) => movement.sourceKey === sourceKey)
    if (existing) continue
    if (variant) {
      const location = item.locationId
        ? data.locations?.find((entry) => entry.id === item.locationId)
        : defaultLocation(data)
      if (!location) throw new Error('Order stock location no longer exists.')
      const balance = balanceFor(data, variant, location.id)
      if (balance.onHand - balance.reserved < item.quantity) throw new Error(`${variant.displayName} has insufficient available stock.`)
      balance.reserved += item.quantity
      balance.updatedAt = now()
      affectedVariants.add(variant.id)
    } else {
      if (product.physicalStock - product.reservedStock < item.quantity) throw new Error(`${product.name} has insufficient available stock.`)
      product.reservedStock += item.quantity
    }
    data.stockMovements.push({
      id: createId('stock-reservation'),
      productId: item.productId,
      variantId: variant?.id,
      locationId: item.locationId,
      quantity: item.quantity,
      kind: 'reservation',
      sourceKey,
      occurredAt: now(),
      note: `Reserved for order ${order.id}.`,
      provenance: 'manual',
    })
  }
  for (const variantId of affectedVariants) {
    const variant = data.productVariants?.find((entry) => entry.id === variantId)
    if (variant) syncVariantAndParent(data, variant)
  }
}

export async function changeOrderStatus(orderId: string, nextStatus: OrderStatus): Promise<Order> {
  let changed: Order
  await mutate((data) => {
    const order = data.orders.find((item) => item.id === orderId)
    if (!order) throw new Error('Order not found.')
    if (order.status === nextStatus) { changed = order; return }
    if (order.status === 'cancelled') throw new Error('A cancelled order cannot be changed.')

    const items = data.orderItems.filter((item) => item.orderId === orderId)

    if (nextStatus === 'confirmed') reserveOrderStock(data, order, items)

    if (nextStatus === 'cancelled') {
      const affectedVariants = new Set<string>()
      for (const item of items) {
        const product = data.products.find((entry) => entry.id === item.productId)
        if (!product) continue
        if (order.status === 'confirmed') {
          const reservationKey = `order:${order.id}:item:${item.id}:reservation`
          const reservation = data.stockMovements.find((movement) => movement.sourceKey === reservationKey) ??
            data.stockMovements.find((movement) => movement.sourceKey === `order:${order.id}:reservation` && movement.productId === item.productId)
          if (reservation) {
            const variant = item.variantId ? data.productVariants?.find((entry) => entry.id === item.variantId) : undefined
            let releaseLocationId = item.locationId
            if (variant) {
              const location = item.locationId
                ? data.locations?.find((entry) => entry.id === item.locationId)
                : defaultLocation(data)
              if (!location) throw new Error('Order stock location no longer exists.')
              releaseLocationId = location.id
              const balance = balanceFor(data, variant, location.id)
              balance.reserved = Math.max(0, balance.reserved - item.quantity)
              balance.updatedAt = now()
              affectedVariants.add(variant.id)
            } else {
              product.reservedStock = Math.max(0, product.reservedStock - item.quantity)
            }
            data.stockMovements.push({
              id: createId('stock-release'),
              productId: item.productId,
              variantId: variant?.id,
              locationId: releaseLocationId,
              quantity: item.quantity,
              kind: 'release',
              sourceKey: `order:${order.id}:item:${item.id}:cancel-release`,
              occurredAt: now(),
              note: `Released reservation for cancelled order ${order.id}.`,
              provenance: 'manual',
            })
          }
        }
      }
      for (const variantId of affectedVariants) {
        const variant = data.productVariants?.find((entry) => entry.id === variantId)
        if (variant) syncVariantAndParent(data, variant)
      }
    }

    order.status = nextStatus
    order.updatedAt = now()
    changed = order
  })
  return changed!
}

export async function changeOrderFulfilmentStatus(orderId: string, nextFulfilmentStatus: FulfilmentStatus): Promise<Order> {
  let changed: Order
  await mutate((data) => {
    const order = data.orders.find((item) => item.id === orderId)
    if (!order) throw new Error('Order not found.')
    if (order.fulfilmentStatus === nextFulfilmentStatus) { changed = order; return }
    if (order.status === 'cancelled') throw new Error('A cancelled order cannot be fulfilled.')

    const items = data.orderItems.filter((item) => item.orderId === orderId)

    if (nextFulfilmentStatus === 'dispatched') {
      const affectedVariants = new Set<string>()
      for (const item of items) {
        const product = data.products.find((entry) => entry.id === item.productId)
        if (!product) throw new Error('A selected product no longer exists.')
        const dispatchKey = `order:${order.id}:item:${item.id}:dispatch`
        if (data.stockMovements.some((movement) => movement.sourceKey === dispatchKey)) continue
        const variant = item.variantId ? data.productVariants?.find((entry) => entry.id === item.variantId) : undefined
        let dispatchLocationId = item.locationId

        if (variant) {
          const location = item.locationId
            ? data.locations?.find((entry) => entry.id === item.locationId)
            : defaultLocation(data)
          if (!location) throw new Error('Order stock location no longer exists.')
          dispatchLocationId = location.id
          const balance = balanceFor(data, variant, location.id)
          if (order.status === 'confirmed') {
            if (balance.reserved < item.quantity) throw new Error(`${variant.displayName} reservation is missing.`)
            balance.reserved -= item.quantity
          } else if (balance.onHand - balance.reserved < item.quantity) {
            throw new Error(`${variant.displayName} has insufficient physical stock.`)
          }
          if (balance.onHand < item.quantity) throw new Error(`${variant.displayName} has insufficient physical stock.`)
          balance.onHand -= item.quantity
          balance.updatedAt = now()
          affectedVariants.add(variant.id)
        } else {
          if (order.status === 'confirmed') {
            if (product.reservedStock < item.quantity) throw new Error(`${product.name} reservation is missing.`)
            product.reservedStock -= item.quantity
            product.physicalStock -= item.quantity
          } else {
            if (product.physicalStock < item.quantity) throw new Error(`${product.name} has insufficient physical stock.`)
            product.physicalStock -= item.quantity
          }
        }
        data.stockMovements.push({
          id: createId('stock-dispatch'),
          productId: item.productId,
          variantId: variant?.id,
          locationId: dispatchLocationId,
          quantity: item.quantity,
          kind: 'dispatch',
          sourceKey: dispatchKey,
          occurredAt: now(),
          note: `Dispatched for order ${order.id}. Physical stock reduced once.`,
          provenance: 'manual',
        })
      }
      for (const variantId of affectedVariants) {
        const variant = data.productVariants?.find((entry) => entry.id === variantId)
        if (variant) syncVariantAndParent(data, variant)
      }
      order.dispatchDate = new Date().toISOString().slice(0, 10)
    }

    order.fulfilmentStatus = nextFulfilmentStatus
    order.updatedAt = now()
    changed = order
  })
  return changed!
}

export async function recordStockReturn(
  productId: string,
  quantity: number,
  kind: 'sellable_return' | 'damaged_return',
  variantId?: string,
  locationId?: string,
): Promise<void> {
  await mutate((data) => {
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Return quantity must be a whole number greater than zero.')
    const product = data.products.find((item) => item.id === productId)
    if (!product) throw new Error('Product not found.')
    const familyVariants = (data.productVariants ?? []).filter((variant) => variant.productId === productId)
    if (familyVariants.length > 1 && !variantId) throw new Error('Select the returned product variant.')
    const variant = familyVariants.find((item) => item.id === variantId) ?? (familyVariants.length === 1 ? familyVariants[0] : undefined)
    if (variantId && !variant) throw new Error('Product variant not found.')
    const location = locationId
      ? data.locations?.find((item) => item.id === locationId)
      : defaultLocation(data)
    if (variant && !location) throw new Error('Select an active stock location.')
    if (variant) {
      const balance = balanceFor(data, variant, location!.id)
      if (kind === 'sellable_return') balance.onHand += quantity
      else balance.damagedQuarantined += quantity
      balance.updatedAt = now()
      syncVariantAndParent(data, variant)
    } else if (kind === 'sellable_return') {
      product.physicalStock += quantity
    }
    data.stockMovements.push({
      id: createId('stock-return'),
      productId,
      variantId: variant?.id,
      locationId: location?.id,
      quantity,
      kind,
      sourceKey: `return:${crypto.randomUUID()}`,
      occurredAt: now(),
      note: kind === 'sellable_return' ? 'Returned item confirmed sellable and restored to physical stock.' : 'Damaged return recorded; it was not added to sellable stock.',
      provenance: 'manual',
    })
  })
}

export async function createInvoiceFromOrder(orderId: string, draft = true): Promise<Invoice> {
  let invoice: Invoice
  await mutate((data) => {
    const existing = data.invoices.find((item) => item.orderId === orderId)
    if (existing) { invoice = existing; return }

    const order = data.orders.find((item) => item.id === orderId)
    if (!order) throw new Error('Order not found.')
    const maximumNumber = data.invoices.reduce((maximum, item) => {
      const match = item.invoiceNumber.match(/(\d+)$/)
      return Math.max(maximum, match ? Number(match[1]) : 0)
    }, 0)

    const invoiceId = createId('invoice')
    invoice = {
      id: invoiceId,
      orderId,
      customerId: order.customerId,
      invoiceNumber: `INV-${String(maximumNumber + 1).padStart(4, '0')}`,
      issueDate: new Date().toISOString().slice(0, 10),
      status: draft ? 'draft' : 'issued',
      currency: 'PKR',
      discountMinor: order.discountMinor,
      shippingMinor: order.shippingMinor,
      manualTaxMinor: 0,
      totalMinor: order.grossTotalMinor,
      paidMinor: 0,
      provenance: 'manual',
    }

    data.invoices.push(invoice)
    for (const orderItem of data.orderItems.filter((item) => item.orderId === orderId)) {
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
  })
  return invoice!
}

export async function recordInvoicePayment(invoiceId: string, amountMinor: number): Promise<Invoice> {
  let saved: Invoice
  await mutate((data) => {
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) throw new Error('Payment amount must be greater than zero.')
    const invoice = data.invoices.find((item) => item.id === invoiceId)
    if (!invoice) throw new Error('Invoice not found.')
    if (invoice.status === 'cancelled') throw new Error('A cancelled invoice cannot receive payment.')

    const nextPaidMinor = Math.min(invoice.totalMinor, invoice.paidMinor + amountMinor)
    if (amountMinor > invoice.totalMinor - invoice.paidMinor) throw new Error('Payment would exceed the invoice balance.')
    invoice.paidMinor = nextPaidMinor
    invoice.status = calculateInvoiceStatus(invoice.totalMinor, invoice.paidMinor, invoice.status)

    data.paymentRecords.push({
      id: createId('customer-payment'),
      payerType: 'customer',
      payerReference: invoice.invoiceNumber,
      paidAt: new Date().toISOString().slice(0, 10),
      amountMinor,
      currency: 'PKR',
      method: 'manual',
      sourceKey: invoice.id,
      provenance: 'manual',
    })
    saved = invoice
  })
  return saved!
}

export async function updateInvoiceStatus(invoiceId: string, status: Invoice['status']): Promise<Invoice> {
  let saved: Invoice
  await mutate((data) => {
    const invoice = data.invoices.find((item) => item.id === invoiceId)
    if (!invoice) throw new Error('Invoice not found.')
    invoice.status = status
    if (status === 'paid' && invoice.paidMinor < invoice.totalMinor) {
      const remaining = invoice.totalMinor - invoice.paidMinor
      invoice.paidMinor = invoice.totalMinor
      data.paymentRecords.push({
        id: createId('customer-payment'), payerType: 'customer', payerReference: invoice.invoiceNumber,
        paidAt: new Date().toISOString().slice(0, 10), amountMinor: remaining, currency: 'PKR', method: 'manual',
        sourceKey: invoice.id, provenance: 'manual',
      })
    }
    if (status === 'cancelled') invoice.status = 'cancelled'
    saved = invoice
  })
  return saved!
}

export async function updateInvoiceTax(invoiceId: string, manualTaxMinor: number): Promise<Invoice> {
  let saved: Invoice
  await mutate((data) => {
    if (!Number.isInteger(manualTaxMinor) || manualTaxMinor < 0) throw new Error('Tax must be a valid non-negative PKR minor-unit amount.')
    const invoice = data.invoices.find((item) => item.id === invoiceId)
    if (!invoice) throw new Error('Invoice not found.')
    if (invoice.status === 'paid' || invoice.status === 'cancelled') throw new Error('Tax cannot be changed after payment or cancellation.')
    const previousTaxMinor = invoice.manualTaxMinor
    invoice.manualTaxMinor = manualTaxMinor
    invoice.totalMinor = invoice.totalMinor - previousTaxMinor + manualTaxMinor
    saved = invoice
  })
  return saved!
}

