import { getAllBusinessData, replaceAllBusinessData } from './database'
import type { BusinessProfile, Customer, Invoice, Order, OrderItem, Product, SharedBusinessData } from '../types/data'
import { calculateLineTotal, calculateOrderSubtotal, calculateInvoiceStatus, canDeleteProduct } from '../domain/sales'

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`
const now = () => new Date().toISOString()

async function mutate(mutator: (data: SharedBusinessData) => void | Promise<void>): Promise<SharedBusinessData> {
  const data = await getAllBusinessData()
  await mutator(data)
  await replaceAllBusinessData(data)
  return data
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
      const stockDifference = saved.physicalStock - existing.physicalStock
      if (stockDifference !== 0) {
        data.stockMovements.push({
          id: createId('stock-adjustment'), productId: saved.id, quantity: Math.abs(stockDifference),
          kind: 'adjustment', sourceKey: `product:${saved.id}:stock-edit:${saved.updatedAt}`,
          occurredAt: now(), provenance: 'manual',
          note: stockDifference > 0 ? `Physical stock adjusted upward by ${stockDifference}.` : `Physical stock adjusted downward by ${Math.abs(stockDifference)}.`,
        })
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
  })
  return saved!
}

export async function deleteProduct(productId: string): Promise<void> {
  await mutate((data) => {
    if (!canDeleteProduct(productId, data)) throw new Error('This product is linked to an order, invoice or stock movement. It cannot be deleted safely.')
    data.products = data.products.filter((product) => product.id !== productId)
  })
}

export async function createEmptyBusiness(name: string, businessType = 'business'): Promise<BusinessProfile> {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Business name is required.')
  let created: BusinessProfile
  await mutate((data) => {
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
  quantity: number
  discountMinor: number
}

export async function createOrder(customerId: string, orderItems: OrderDraftItem[], discountMinor: number, shippingMinor: number, status: 'draft' | 'confirmed' = 'draft'): Promise<Order> {
  let created: Order
  await mutate((data) => {
    if (!customerId) throw new Error('Select a customer.')
    if (!data.customers.some((customer) => customer.id === customerId)) throw new Error('The selected customer is not saved.')
    if (!orderItems.length) throw new Error('Add at least one product.')

    const normalizedItems: OrderItem[] = []
    for (const input of orderItems) {
      if (!Number.isInteger(input.quantity) || input.quantity <= 0) throw new Error('Order quantities must be whole numbers greater than zero.')
      const product = data.products.find((item) => item.id === input.productId)
      if (!product) throw new Error('A selected product no longer exists.')
      if (status === 'confirmed' && product.physicalStock - product.reservedStock < input.quantity) throw new Error(`${product.name} has insufficient available stock.`)
      normalizedItems.push({
        id: createId('order-item'),
        orderId: '',
        productId: product.id,
        quantity: input.quantity,
        unitPriceMinor: product.sellingPriceMinor,
        discountMinor: Math.max(0, input.discountMinor),
        lineTotalMinor: calculateLineTotal(product.sellingPriceMinor, input.quantity, input.discountMinor),
      })
    }

    const orderId = createId('order').replace('order-', 'O-')
    const subtotal = calculateOrderSubtotal(normalizedItems)
    created = {
      id: orderId,
      customerId,
      orderDate: new Date().toISOString().slice(0, 10),
      status,
      paymentMethod: 'cod',
      currency: 'PKR',
      discountMinor: Math.max(0, discountMinor),
      shippingMinor: Math.max(0, shippingMinor),
      grossTotalMinor: Math.max(0, subtotal - discountMinor + shippingMinor),
      expectedCourierFeeMinor: 0,
      expectedNetSettlementMinor: Math.max(0, subtotal - discountMinor + shippingMinor),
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
  for (const item of items) {
    const product = data.products.find((entry) => entry.id === item.productId)
    if (!product) throw new Error('A selected product no longer exists.')
    const existing = data.stockMovements.find((movement) => movement.sourceKey === `order:${order.id}:reservation` && movement.productId === item.productId)
    if (existing) continue
    if (product.physicalStock - product.reservedStock < item.quantity) throw new Error(`${product.name} has insufficient available stock.`)
    product.reservedStock += item.quantity
    data.stockMovements.push({
      id: createId('stock-reservation'),
      productId: item.productId,
      quantity: item.quantity,
      kind: 'reservation',
      sourceKey: `order:${order.id}:reservation`,
      occurredAt: now(),
      note: `Reserved for order ${order.id}.`,
      provenance: 'manual',
    })
  }
}

export async function changeOrderStatus(orderId: string, nextStatus: Order['status']): Promise<Order> {
  let changed: Order
  await mutate((data) => {
    const order = data.orders.find((item) => item.id === orderId)
    if (!order) throw new Error('Order not found.')
    if (order.status === nextStatus) { changed = order; return }
    if (order.status === 'dispatched' && nextStatus !== 'dispatched') throw new Error('A dispatched order cannot be released or cancelled as a pre-dispatch reservation.')

    const items = data.orderItems.filter((item) => item.orderId === orderId)
    if (nextStatus === 'confirmed') reserveOrderStock(data, order, items)

    if (nextStatus === 'dispatched') {
      for (const item of items) {
        const product = data.products.find((entry) => entry.id === item.productId)
        if (!product) throw new Error('A selected product no longer exists.')
        const dispatchKey = `order:${order.id}:dispatch`
        if (data.stockMovements.some((movement) => movement.sourceKey === dispatchKey && movement.productId === item.productId)) continue

        if (order.status === 'confirmed') {
          if (product.reservedStock < item.quantity) throw new Error(`${product.name} reservation is missing.`)
          product.reservedStock -= item.quantity
          product.physicalStock -= item.quantity
        } else {
          if (product.physicalStock < item.quantity) throw new Error(`${product.name} has insufficient physical stock.`)
          product.physicalStock -= item.quantity
        }
        data.stockMovements.push({
          id: createId('stock-dispatch'),
          productId: item.productId,
          quantity: item.quantity,
          kind: 'dispatch',
          sourceKey: dispatchKey,
          occurredAt: now(),
          note: `Dispatched for order ${order.id}. Physical stock reduced once.`,
          provenance: 'manual',
        })
      }
    }

    if (nextStatus === 'cancelled') {
      if (order.status === 'dispatched') throw new Error('A dispatched order cannot be cancelled before a return is recorded.')
      for (const item of items) {
        const product = data.products.find((entry) => entry.id === item.productId)
        if (!product) continue
        if (order.status === 'confirmed') {
          const reservationKey = `order:${order.id}:reservation`
          const reservation = data.stockMovements.find((movement) => movement.sourceKey === reservationKey && movement.productId === item.productId)
          if (reservation) {
            product.reservedStock = Math.max(0, product.reservedStock - item.quantity)
            data.stockMovements.push({ id: createId('stock-release'), productId: item.productId, quantity: item.quantity, kind: 'release', sourceKey: `order:${order.id}:cancel-release`, occurredAt: now(), note: `Released reservation for cancelled order ${order.id}.`, provenance: 'manual' })
          }
        }
      }
    }

    order.status = nextStatus
    order.updatedAt = now()
    changed = order
  })
  return changed!
}

export async function recordStockReturn(productId: string, quantity: number, kind: 'sellable_return' | 'damaged_return'): Promise<void> {
  await mutate((data) => {
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Return quantity must be a whole number greater than zero.')
    const product = data.products.find((item) => item.id === productId)
    if (!product) throw new Error('Product not found.')
    if (kind === 'sellable_return') product.physicalStock += quantity
    data.stockMovements.push({
      id: createId('stock-return'),
      productId,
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
      data.invoiceLines.push({
        id: createId('invoice-line'),
        invoiceId,
        productId: orderItem.productId,
        description: product?.name ?? 'Product',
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
