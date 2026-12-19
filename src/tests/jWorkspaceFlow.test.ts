import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createJReferenceData } from '../data/jReferenceData'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import { saveSupplier } from '../services/khataRepository'
import { receivePurchaseOrder, savePurchaseOrder } from '../services/purchaseRepository'
import { postSaleAtomic, recordSaleReturn, searchProducts } from '../services/posRepository'
import { calculateShopAnalytics } from '../domain/shopAnalytics'
import { createBackupFile, parseBackupFile } from '../services/backup'

beforeEach(async () => { await replaceAllBusinessData(createJReferenceData()) })

describe('J. reference persisted operations', () => {
  it('searches exact variant SKU and multiple words without confusing sibling variants', async () => {
    const result = await searchProducts('J-TEST-KURTA-L')
    expect(result[0]?.sku).toBe('J-TEST-KURTA-L')
    expect(result).toHaveLength(1)
    expect((await searchProducts('navy kurta')).map((row) => row.sku)).toContain('J-TEST-KURTA-L')
    expect(await searchProducts('not-a-product')).toEqual([])
  })

  it('connects purchase, receipt, POS, invoice, tender, return, analytics and backup without duplicate posting', async () => {
    let data = await getAllBusinessData()
    const variant = data.productVariants!.find((row) => row.sku === 'J-TEST-KURTA-L')!
    const location = data.locations!.find((row) => row.isDefault)!
    const supplier = await saveSupplier({ name: 'Reference apparel supplier' })
    const today = new Date().toISOString().slice(0, 10)
    const po = await savePurchaseOrder({ poNumber: 'REFERENCE-PO-1', supplierId: supplier.id, locationId: location.id, orderDate: today, currency: 'PKR', lines: [{ variantId: variant.id, orderedQty: 5, unitCostMinor: 120_000 }] })
    data = await getAllBusinessData()
    const stock = () => data.stockBalances!.find((row) => row.variantId === variant.id && row.locationId === location.id)!
    expect(stock().onHand).toBe(0)
    expect(stock().incoming).toBe(5)
    await receivePurchaseOrder({ purchaseOrderId: po.id, grnNumber: 'REF-GRN-1', receivedDate: today, sourceKey: 'ref-grn-1', lines: [{ purchaseOrderLineId: data.purchaseOrderLines!.find((row) => row.purchaseOrderId === po.id)!.id, receivedQty: 4, damagedQty: 1 }] })
    data = await getAllBusinessData()
    expect(stock()).toMatchObject({ onHand: 4, damagedQuarantined: 1, incoming: 0 })
    const sale = { channel: 'pos' as const, paymentMethod: 'cash' as const, staffId: 'ref-cashier', items: [{ productId: variant.productId, variantId: variant.id, locationId: location.id, quantity: 2, discountMinor: 20_000 }], discountMinor: 0, shippingMinor: 0, tenders: [{ method: 'cash', amountMinor: 480_000 }], idempotencyKey: 'ref-sale-1' }
    const posted = await postSaleAtomic(sale)
    const repeated = await postSaleAtomic(sale)
    expect(repeated.order.id).toBe(posted.order.id)
    data = await getAllBusinessData()
    expect(stock().onHand).toBe(2)
    expect(data.orders.filter((row) => row.id === posted.order.id)).toHaveLength(1)
    expect(data.invoices.filter((row) => row.orderId === posted.order.id)).toHaveLength(1)
    expect(data.orderTenders!.filter((row) => row.orderId === posted.order.id)).toHaveLength(1)
    expect(data.products.find((row) => row.id === variant.productId)!.physicalStock).toBe(100)
    const item = data.orderItems.find((row) => row.orderId === posted.order.id)!
    const ret = { originalOrderId: posted.order.id, originalOrderItemId: item.id, variantId: variant.id, locationId: location.id, quantity: 1, reason: 'Exchange rejected; refund', inspectionResult: 'sellable' as const, refundAmountMinor: 240_000, refundMethod: 'cash' as const, idempotencyKey: 'ref-return-1' }
    const firstReturn = await recordSaleReturn(ret)
    expect((await recordSaleReturn(ret)).id).toBe(firstReturn.id)
    data = await getAllBusinessData()
    expect(stock().onHand).toBe(3)
    expect(data.saleReturns!.filter((row) => row.originalOrderId === posted.order.id)).toHaveLength(1)
    const analytics = calculateShopAnalytics(data, { preset: 'custom', customStart: today, customEnd: today, variantId: variant.id })
    expect(analytics.totals.netSalesMinor).toBe(240_000)
    expect(analytics.totals.cogsMinor).toBe(120_000)
    const restored = parseBackupFile(JSON.stringify(createBackupFile(data)))
    expect(restored.saleReturns!.find((row) => row.id === firstReturn.id)).toBeDefined()
    expect(restored.businessProfiles).toHaveLength(1)
  })
})
