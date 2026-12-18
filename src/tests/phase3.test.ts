import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import {
  changeOrderFulfilmentStatus,
  changeOrderStatus,
  createInvoiceFromOrder,
  createOrder,
  deleteProduct,
  recordInvoicePayment,
  recordStockReturn,
  saveCustomer,
  saveProduct,
  updateInvoiceTax,
} from '../services/salesRepository'

beforeEach(async () => {
  await replaceAllBusinessData(createDemoBusinessData())
})

describe('Phase 3 sales and stock rules', () => {
  it('creates an order, reserves stock, then dispatches and reduces physical stock once', async () => {
    const order = await createOrder({ customerId: 'customer-ahsan-demo', items: [{ productId: 'product-sh-blk', quantity: 1, discountMinor: 0 }], discountMinor: 0, shippingMinor: 0, status: 'confirmed' })
    let data = await getAllBusinessData()
    let shirt = data.products.find((product) => product.id === 'product-sh-blk')!
    expect(shirt.physicalStock).toBe(98)
    expect(shirt.reservedStock).toBe(1)

    await changeOrderFulfilmentStatus(order.id, 'dispatched')
    data = await getAllBusinessData()
    shirt = data.products.find((product) => product.id === 'product-sh-blk')!
    expect(shirt.physicalStock).toBe(97)
    expect(shirt.reservedStock).toBe(0)

    await changeOrderFulfilmentStatus(order.id, 'dispatched')
    data = await getAllBusinessData()
    shirt = data.products.find((product) => product.id === 'product-sh-blk')!
    expect(shirt.physicalStock).toBe(97)
  })

  it('cancels a confirmed order and releases its reservation', async () => {
    const order = await createOrder({ customerId: 'customer-ahsan-demo', items: [{ productId: 'product-jk-blk', quantity: 2, discountMinor: 0 }], discountMinor: 0, shippingMinor: 0, status: 'confirmed' })
    await changeOrderStatus(order.id, 'cancelled')

    const data = await getAllBusinessData()
    const jacket = data.products.find((product) => product.id === 'product-jk-blk')!
    expect(jacket.physicalStock).toBe(20)
    expect(jacket.reservedStock).toBe(0)
  })

  it('restores sellable returns but damaged returns do not increase stock', async () => {
    await recordStockReturn('product-sh-blk', 3, 'sellable_return')
    await recordStockReturn('product-tr-blu', 2, 'damaged_return')

    const data = await getAllBusinessData()
    expect(data.products.find((product) => product.id === 'product-sh-blk')!.physicalStock).toBe(101)
    expect(data.products.find((product) => product.id === 'product-tr-blu')!.physicalStock).toBe(57)
  })

  it('creates a draft invoice without changing stock or automatically marking it paid', async () => {
    const before = await getAllBusinessData()
    const shirtBefore = before.products.find((product) => product.id === 'product-sh-blk')!.physicalStock

    const invoice = await createInvoiceFromOrder('O-101', true)
    const after = await getAllBusinessData()

    expect(invoice.status).toBe('draft')
    expect(invoice.paidMinor).toBe(0)
    expect(after.products.find((product) => product.id === 'product-sh-blk')!.physicalStock).toBe(shirtBefore)
    expect(after.invoiceLines.filter((line) => line.invoiceId === invoice.id)).toHaveLength(1)
  })

  it('records full and partial invoice payments separately', async () => {
    const invoice = await createInvoiceFromOrder('O-101', false)
    const partial = await recordInvoicePayment(invoice.id, 100000)
    expect(partial.status).toBe('partly_paid')
    expect(partial.paidMinor).toBe(100000)

    const paid = await recordInvoicePayment(invoice.id, 400000)
    expect(paid.status).toBe('paid')
    expect(paid.paidMinor).toBe(500000)

    const data = await getAllBusinessData()
    expect(data.paymentRecords.filter((payment) => payment.sourceKey === invoice.id)).toHaveLength(2)
  })

  it('prevents deleting products linked to orders, invoices or stock movements', async () => {
    await expect(deleteProduct('product-sh-blk')).rejects.toThrow('linked to an order')
  })

  it('creates and edits products and records stock adjustments', async () => {
    const created = await saveProduct({ sku: 'TEST-001', name: 'Test Shirt', currency: 'PKR', sellingPriceMinor: 200000, purchaseCostMinor: 100000, packagingCostMinor: 1000, deliveryCostMinor: 1500, otherVariableCostMinor: 500, openingStock: 12, physicalStock: 12, reservedStock: 0, reorderLevel: 3, active: true })
    expect(created.totalVariableCostMinor).toBe(103000)

    await saveProduct({ id: created.id, sku: 'TEST-001', name: 'Test Shirt Edited', currency: 'PKR', sellingPriceMinor: 210000, purchaseCostMinor: 100000, packagingCostMinor: 1000, deliveryCostMinor: 1500, otherVariableCostMinor: 500, openingStock: 12, physicalStock: 15, reservedStock: 0, reorderLevel: 3, active: true })

    const data = await getAllBusinessData()
    const edited = data.products.find((product) => product.id === created.id)!
    expect(edited.name).toBe('Test Shirt Edited')
    expect(edited.physicalStock).toBe(15)
    expect(data.stockMovements.some((movement) => movement.kind === 'adjustment' && movement.productId === created.id)).toBe(true)
  })

  it('creates and edits searched customers', async () => {
    const customer = await saveCustomer({ displayName: 'Test Buyer', phone: '03001234567', email: 'buyer@example.com' })
    const edited = await saveCustomer({ id: customer.id, displayName: 'Test Buyer Updated', phone: '03007654321', email: 'updated@example.com' })

    const data = await getAllBusinessData()
    expect(data.customers.some((item) => item.id === edited.id && item.displayName === 'Test Buyer Updated')).toBe(true)
  })

  it('creates a multi-product order and calculates discounts, shipping and totals', async () => {
    const order = await createOrder({ customerId: 'customer-ahsan-demo', items: [
      { productId: 'product-sh-blk', quantity: 2, discountMinor: 10000 },
      { productId: 'product-tr-blu', quantity: 1, discountMinor: 5000 },
    ], discountMinor: 5000, shippingMinor: 50000, status: 'draft' })

    expect(order.grossTotalMinor).toBe(880000)
    const data = await getAllBusinessData()
    expect(data.orderItems.filter((item) => item.orderId === order.id)).toHaveLength(2)
  })

  it('updates manual tax without creating a payment or changing stock', async () => {
    const invoice = await createInvoiceFromOrder('O-101', true)
    const taxed = await updateInvoiceTax(invoice.id, 50000)

    expect(taxed.manualTaxMinor).toBe(50000)
    expect(taxed.totalMinor).toBe(550000)
    expect(taxed.paidMinor).toBe(0)

    const data = await getAllBusinessData()
    expect(data.products.find((product) => product.id === 'product-sh-blk')!.physicalStock).toBe(98)
  })

  it('derives the three dispatched demo stock balances from opening stock and dispatch movements', async () => {
    const data = await getAllBusinessData()
    for (const product of data.products.filter((item) => item.sku === 'SH-BLK' || item.sku === 'TR-BLU' || item.sku === 'JK-BLK')) {
      const dispatched = data.stockMovements
        .filter((movement) => movement.productId === product.id && movement.kind === 'dispatch')
        .reduce((quantity, movement) => quantity + movement.quantity, 0)
      expect(product.openingStock - dispatched).toBe(product.physicalStock)
    }

    expect(data.products.find((product) => product.sku === 'SH-BLK')!.physicalStock).toBe(98)
    expect(data.products.find((product) => product.sku === 'TR-BLU')!.physicalStock).toBe(57)
    expect(data.products.find((product) => product.sku === 'JK-BLK')!.physicalStock).toBe(20)
  })
})
