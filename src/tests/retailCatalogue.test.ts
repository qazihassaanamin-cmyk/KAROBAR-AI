import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deleteDB, openDB } from 'idb'
import { allocateLandedCosts, derivePurchaseOrderStatus, validateGoodsReceiptInput } from '../domain/purchasing'
import { findDuplicateBarcodes, findDuplicateSkus, generateVariantMatrixCombinations } from '../domain/catalogue'
import { createDemoBusinessData } from '../data/demoData'
import { migrateSharedBusinessData } from '../domain/catalogueMigration'
import { saveSupplier, saveSupplierBill } from '../services/khataRepository'
import { createBackupFile, parseBackupFile } from '../services/backup'
import { DATABASE_NAME, DATABASE_VERSION, getAllBusinessData, openKarobarDatabase, replaceAllBusinessData, STORE_NAMES } from '../services/database'
import { adjustStockBalance, bulkUpdateProductVariants, saveLocation, saveProductFamily, updateParentProductMetadata, updateProductVariant } from '../services/catalogueRepository'
import { allocateReceiptLandedCost, receivePurchaseOrder, recordPurchaseReturn, savePurchaseOrder } from '../services/purchaseRepository'
import { supplierBillOutstanding } from '../domain/khata'

const NEW_STORES = new Set([
  'locations',
  'productVariants',
  'stockBalances',
  'purchaseOrders',
  'purchaseOrderLines',
  'goodsReceipts',
  'goodsReceiptLines',
  'landedCostAllocations',
  'purchaseReturns',
])
const PRE_CATALOGUE_DATABASE_VERSION = 6
const money = (rupees: number) => rupees * 100

beforeEach(async () => {
  await deleteDB(DATABASE_NAME)
})

afterEach(async () => {
  await deleteDB(DATABASE_NAME)
})

async function createRetailFixture() {
  await replaceAllBusinessData(createDemoBusinessData())
  const supplier = await saveSupplier({ name: 'Test Apparel Supplier' })
  const family = await saveProductFamily({
    name: 'Retail Hoodie',
    category: 'Clothing',
    brand: 'Sample Brand',
    defaultSupplierId: supplier.id,
    tags: ['winter', 'hoodie'],
    imageUrls: ['https://example.test/hoodie.png'],
    variants: [
      {
        displayName: 'Black / Small',
        attributes: { color: 'Black', size: 'S' },
        sku: 'HD-BLK-S',
        barcode: 'BC-001',
        sellingPriceMinor: money(2500),
        purchaseCostMinor: money(800),
        packagingCostMinor: money(20),
        deliveryCostMinor: money(30),
        otherVariableCostMinor: money(10),
        reorderLevel: 2,
        initialStock: 5,
      },
      {
        displayName: 'Black / Medium',
        attributes: { color: 'Black', size: 'M' },
        sku: 'HD-BLK-M',
        barcode: 'BC-001',
        sellingPriceMinor: money(2600),
        purchaseCostMinor: money(850),
        packagingCostMinor: money(20),
        deliveryCostMinor: money(30),
        otherVariableCostMinor: money(10),
        reorderLevel: 2,
        initialStock: 0,
      },
    ],
  })
  const data = await getAllBusinessData()
  const variants = data.productVariants!
    .filter((variant) => variant.productId === family.id)
    .sort((left, right) => right.physicalStock - left.physicalStock || left.sku.localeCompare(right.sku))
  const location = data.locations!.find((item) => item.isDefault)!
  return { supplier, family, variants, location }
}

describe('safe catalogue migration', () => {
  it('converts legacy products without losing historical links and is idempotent', () => {
    const legacy = createDemoBusinessData()
    legacy.invoiceLines.push({
      id: 'legacy-invoice-line',
      invoiceId: 'legacy-invoice',
      productId: legacy.products[0].id,
      description: 'Legacy product line',
      quantity: 1,
      unitPriceMinor: legacy.products[0].sellingPriceMinor,
      discountMinor: 0,
      lineTotalMinor: legacy.products[0].sellingPriceMinor,
    })
    const first = migrateSharedBusinessData(legacy)
    expect(first.report.createdVariants).toBe(legacy.products.length)
    expect(first.data.productVariants).toHaveLength(legacy.products.length)
    expect(first.data.stockBalances).toHaveLength(legacy.products.length)
    expect(first.data.orderItems.every((item) => item.variantId && item.locationId)).toBe(true)
    expect(first.data.invoiceLines.find((line) => line.id === 'legacy-invoice-line')?.variantId).toBe(`variant-${legacy.products[0].id}`)
    expect(first.data.stockMovements.every((movement) => movement.variantId)).toBe(true)

    const second = migrateSharedBusinessData(first.data)
    expect(second.report.createdVariants).toBe(0)
    expect(second.report.createdStockBalances).toBe(0)
    expect(second.data.productVariants).toHaveLength(legacy.products.length)
  })

  it('upgrades a version-six IndexedDB in one transaction while preserving order and invoice history', async () => {
    const legacy = createDemoBusinessData()
    legacy.invoiceLines.push({
      id: 'legacy-invoice-line',
      invoiceId: 'legacy-invoice',
      productId: legacy.products[0].id,
      description: 'Legacy product line',
      quantity: 1,
      unitPriceMinor: legacy.products[0].sellingPriceMinor,
      discountMinor: 0,
      lineTotalMinor: legacy.products[0].sellingPriceMinor,
    })
    const legacyStoreNames = STORE_NAMES.filter((name) => !NEW_STORES.has(name))
    const oldDb = await openDB(DATABASE_NAME, PRE_CATALOGUE_DATABASE_VERSION, {
      upgrade(database) {
        for (const name of legacyStoreNames) database.createObjectStore(name, { keyPath: 'id' })
      },
    })
    const records = legacy as unknown as Record<string, unknown[]>
    for (const name of legacyStoreNames) {
      for (const record of records[name] ?? []) await oldDb.put(name, record)
    }
    oldDb.close()

    const upgraded = await openKarobarDatabase()
    upgraded.close()
    const migrated = await getAllBusinessData()
    expect(migrated.productVariants).toHaveLength(legacy.products.length)
    expect(migrated.orderItems.find((item) => item.id === legacy.orderItems[0].id)?.variantId).toBe(`variant-${legacy.products[0].id}`)
    expect(migrated.invoiceLines.find((line) => line.id === 'legacy-invoice-line')?.variantId).toBe(`variant-${legacy.products[0].id}`)
    expect(migrated.stockBalances?.every((balance) => balance.locationId === migrated.locations?.[0].id)).toBe(true)
    const backupDb = await openDB(DATABASE_NAME, DATABASE_VERSION)
    const backup = await backupDb.get('migrationBackups', `schema-v${PRE_CATALOGUE_DATABASE_VERSION}-to-v${DATABASE_VERSION}`)
    expect(backup?.stores.products?.map((record: unknown) => (record as { id: string }).id).sort()).toEqual(legacy.products.map((record) => record.id).sort())
    expect(backup?.stores.orderItems?.map((record: unknown) => (record as { id: string }).id).sort()).toEqual(legacy.orderItems.map((record) => record.id).sort())
    expect(backup?.stores.productVariants).toBeUndefined()
    backupDb.close()
  })

  it('backs up a version-seven catalogue before upgrading without replacing existing catalogue records', async () => {
    const legacy = createDemoBusinessData()
    const seeded = migrateSharedBusinessData(legacy).data
    const oldDb = await openDB(DATABASE_NAME, 7, {
      upgrade(database) {
        for (const name of STORE_NAMES) {
          database.createObjectStore(name, { keyPath: 'id' })
        }
      },
    })
    const records = seeded as unknown as Record<string, unknown[]>
    for (const name of STORE_NAMES) {
      for (const record of records[name] ?? []) await oldDb.put(name, record)
    }
    oldDb.close()

    const upgraded = await openKarobarDatabase()
    const backup = await upgraded.get('migrationBackups', `schema-v7-to-v${DATABASE_VERSION}`)
    expect(backup?.stores.products?.map((record) => (record as { id: string }).id).sort()).toEqual(seeded.products.map((record) => record.id).sort())
    expect(backup?.stores.productVariants?.map((record) => (record as { id: string }).id).sort()).toEqual(seeded.productVariants?.map((record) => record.id).sort())
    expect((await upgraded.getAll('products')).map((record) => (record as { id: string }).id).sort()).toEqual(seeded.products.map((record) => record.id).sort())
    expect((await upgraded.getAll('productVariants')).map((record) => (record as { id: string }).id).sort()).toEqual(seeded.productVariants?.map((record) => record.id).sort())
    upgraded.close()
  })

  it('aborts a failed schema migration without deleting the old database records', async () => {
    const legacy = createDemoBusinessData()
    const legacyStoreNames = STORE_NAMES.filter((name) => !NEW_STORES.has(name))
    const oldDb = await openDB(DATABASE_NAME, PRE_CATALOGUE_DATABASE_VERSION, {
      upgrade(database) {
        for (const name of legacyStoreNames) database.createObjectStore(name, { keyPath: 'id' })
      },
    })
    await oldDb.put('businessProfiles', {
      ...legacy.businessProfiles[0],
      baseCurrency: 'USD',
    })
    oldDb.close()

    await expect(openKarobarDatabase()).rejects.toThrow()
    const stillOld = await openDB(DATABASE_NAME, PRE_CATALOGUE_DATABASE_VERSION)
    expect(stillOld.version).toBe(PRE_CATALOGUE_DATABASE_VERSION)
    expect((await stillOld.getAll('businessProfiles'))[0]).toMatchObject({ baseCurrency: 'USD' })
    expect(stillOld.objectStoreNames.contains('productVariants')).toBe(false)
    stillOld.close()
  })

  it('creates default variants and balances when restoring a legacy backup', async () => {
    const parsed = parseBackupFile(JSON.stringify(createBackupFile(createDemoBusinessData())))
    expect(parsed.productVariants).toEqual([])
    await replaceAllBusinessData(parsed)
    const restored = await getAllBusinessData()
    expect(restored.productVariants).toHaveLength(restored.products.length)
    expect(restored.stockBalances).toHaveLength(restored.products.length)
  })
})

describe('variant catalogue and inventory', () => {
  it('generates size and color combinations, normalizes SKU uniqueness and flags duplicate barcodes', async () => {
    const combinations = generateVariantMatrixCombinations({ colors: ['Black', 'Navy'], sizes: ['S', 'M'] })
    expect(combinations).toHaveLength(4)
    expect(combinations.map((item) => item.displayName)).toContain('Navy / M')
    const { variants } = await createRetailFixture()
    expect(findDuplicateBarcodes(variants)).toEqual([
      { barcode: 'BC-001', variantIds: [variants[0].id, variants[1].id], skus: ['HD-BLK-S', 'HD-BLK-M'] },
    ])
    await expect(updateProductVariant(variants[1].id, {
      displayName: variants[1].displayName,
      attributes: variants[1].attributes,
      sku: 'hd-blk-s',
      barcode: variants[1].barcode,
      sellingPriceMinor: variants[1].sellingPriceMinor,
      purchaseCostMinor: variants[1].purchaseCostMinor,
      packagingCostMinor: variants[1].packagingCostMinor,
      deliveryCostMinor: variants[1].deliveryCostMinor,
      otherVariableCostMinor: variants[1].otherVariableCostMinor,
      reorderLevel: variants[1].reorderLevel,
    })).rejects.toThrow('already assigned')
  })

  it('reports legacy duplicate SKUs and bulk edits existing variants without creating records', async () => {
    const { variants } = await createRetailFixture()
    const duplicated = variants.map((variant) => ({ ...variant, sku: 'DUPLICATE' }))
    expect(findDuplicateSkus(duplicated)).toEqual([
      expect.objectContaining({ sku: 'DUPLICATE', variantIds: duplicated.map((variant) => variant.id) }),
    ])

    const historyBefore = (await getAllBusinessData()).productCostHistory.length
    await expect(bulkUpdateProductVariants([
      { sku: variants[0].sku, purchaseCostMinor: money(900) },
      { sku: 'MISSING-SKU', reorderLevel: 4 },
    ])).rejects.toThrow('was not found')
    expect((await getAllBusinessData()).productVariants?.find((variant) => variant.id === variants[0].id)?.purchaseCostMinor).toBe(money(800))

    expect(await bulkUpdateProductVariants([
      { sku: variants[0].sku.toLowerCase(), sellingPriceMinor: money(2700), purchaseCostMinor: money(900), reorderLevel: 3 },
    ])).toBe(1)
    const data = await getAllBusinessData()
    expect(data.productVariants?.find((variant) => variant.id === variants[0].id)).toMatchObject({
      sellingPriceMinor: money(2700), purchaseCostMinor: money(900), reorderLevel: 3,
    })
    expect(data.productCostHistory).toHaveLength(historyBefore + 1)

    const legacyData = await getAllBusinessData()
    legacyData.productVariants = legacyData.productVariants?.map((variant) =>
      duplicated.some((item) => item.id === variant.id) ? { ...variant, sku: 'DUPLICATE' } : variant,
    )
    await replaceAllBusinessData(legacyData)
    await expect(bulkUpdateProductVariants([{ sku: 'DUPLICATE', sellingPriceMinor: money(3000) }]))
      .rejects.toThrow('matches multiple existing variants')
  })

  it('edits parent metadata without changing variant IDs or location stock', async () => {
    const { family, variants } = await createRetailFixture()
    const before = await getAllBusinessData()
    await updateParentProductMetadata({
      productId: family.id,
      name: 'Updated Hoodie',
      description: 'Updated parent description',
      category: 'Outerwear',
      brand: 'Updated Brand',
      season: 'Winter',
      tags: ['featured'],
      imageUrls: ['https://example.test/updated.png'],
    })
    const after = await getAllBusinessData()
    expect(after.products.find((product) => product.id === family.id)).toMatchObject({
      name: 'Updated Hoodie', category: 'Outerwear', brand: 'Updated Brand', season: 'Winter', tags: ['featured'],
    })
    expect(after.productVariants?.filter((variant) => variant.productId === family.id).map((variant) => variant.id).sort())
      .toEqual(variants.map((variant) => variant.id).sort())
    expect(after.stockBalances?.filter((balance) => variants.some((variant) => variant.id === balance.variantId)))
      .toEqual(before.stockBalances?.filter((balance) => variants.some((variant) => variant.id === balance.variantId)))
  })

  it('tracks stock by location and keeps the parent summary synchronized', async () => {
    const { family, variants } = await createRetailFixture()
    const warehouse = await saveLocation({ name: 'Warehouse', kind: 'warehouse' })
    await adjustStockBalance({ variantId: variants[0].id, locationId: warehouse.id, quantityChange: 3, note: 'Counted additional stock.' })
    const data = await getAllBusinessData()
    const updatedVariant = data.productVariants!.find((variant) => variant.id === variants[0].id)!
    const parent = data.products.find((product) => product.id === family.id)!
    expect(data.stockBalances!.filter((balance) => balance.variantId === variants[0].id).map((balance) => balance.onHand).sort((a, b) => a - b)).toEqual([3, 5])
    expect(updatedVariant.physicalStock).toBe(8)
    expect(parent.physicalStock).toBe(8)
    expect(data.stockMovements.some((movement) => movement.variantId === variants[0].id && movement.locationId === warehouse.id && movement.kind === 'adjustment')).toBe(true)
  })
})

describe('purchasing, receiving and payables', () => {
  it('supports partial receipts, WAC, damaged quarantine, one-time stock posting and supplier bills without duplicate stock', async () => {
    const { supplier, variants, location } = await createRetailFixture()
    const variant = variants[0]
    const po = await savePurchaseOrder({
      poNumber: 'PO-TEST-1',
      supplierId: supplier.id,
      locationId: location.id,
      orderDate: '2026-12-20',
      currency: 'PKR',
      lines: [{ variantId: variant.id, orderedQty: 10, unitCostMinor: money(1000) }],
    })
    let data = await getAllBusinessData()
    const initialBalance = data.stockBalances!.find((balance) => balance.variantId === variant.id && balance.locationId === location.id)!
    expect(initialBalance.onHand).toBe(5)
    expect(initialBalance.incoming).toBe(10)

    const receipt = await receivePurchaseOrder({
      purchaseOrderId: po.id,
      grnNumber: 'GRN-TEST-1',
      receivedDate: '2026-12-21',
      sourceKey: 'supplier-note-1',
      lines: [{ purchaseOrderLineId: data.purchaseOrderLines![0].id, receivedQty: 4, damagedQty: 1, discrepancyNote: 'One unit damaged.' }],
    })
    data = await getAllBusinessData()
    const balance = data.stockBalances!.find((item) => item.variantId === variant.id && item.locationId === location.id)!
    const updatedVariant = data.productVariants!.find((item) => item.id === variant.id)!
    expect(balance).toMatchObject({ onHand: 9, incoming: 5, damagedQuarantined: 1 })
    expect(updatedVariant.purchaseCostMinor).toBe(Math.round((5 * money(800) + 4 * money(1000)) / 9))
    expect(data.purchaseOrders!.find((item) => item.id === po.id)?.status).toBe('partially_received')
    expect(data.goodsReceiptLines!.find((line) => line.goodsReceiptId === receipt.id)).toMatchObject({ receivedQty: 4, damagedQty: 1 })

    await expect(receivePurchaseOrder({
      purchaseOrderId: po.id,
      grnNumber: 'GRN-OVER',
      receivedDate: '2026-12-22',
      sourceKey: 'supplier-note-over',
      lines: [{ purchaseOrderLineId: data.purchaseOrderLines![0].id, receivedQty: 6 }],
    })).rejects.toThrow('exceeds remaining open PO quantity')
    await expect(receivePurchaseOrder({
      purchaseOrderId: po.id,
      grnNumber: 'GRN-TEST-1',
      receivedDate: '2026-12-22',
      sourceKey: 'supplier-note-duplicate',
      lines: [{ purchaseOrderLineId: data.purchaseOrderLines![0].id, receivedQty: 1 }],
    })).rejects.toThrow('already been posted')

    await saveSupplierBill({
      supplierId: supplier.id,
      billNumber: 'BILL-TEST-1',
      issueDate: '2026-12-21',
      amountMinor: money(4000),
      purchaseOrderId: po.id,
      goodsReceiptId: receipt.id,
    })
    data = await getAllBusinessData()
    expect(data.stockBalances!.find((item) => item.variantId === variant.id && item.locationId === location.id)?.onHand).toBe(9)
    expect(supplierBillOutstanding(data.supplierBills[0], data.paymentAllocations, data.ledgerAdjustments)).toBe(money(4000))
    await expect(saveSupplierBill({
      supplierId: supplier.id,
      billNumber: 'BILL-TEST-2',
      issueDate: '2026-12-21',
      amountMinor: money(4000),
      purchaseOrderId: po.id,
      goodsReceiptId: receipt.id,
    })).rejects.toThrow('already linked')
  })

  it('allocates landed costs to receipt lines and posts purchase-return credits against stock and payables', async () => {
    const { supplier, variants, location } = await createRetailFixture()
    const variant = variants[0]
    const po = await savePurchaseOrder({
      poNumber: 'PO-COST-1',
      supplierId: supplier.id,
      locationId: location.id,
      orderDate: '2026-12-20',
      currency: 'PKR',
      lines: [{ variantId: variant.id, orderedQty: 4, unitCostMinor: money(1000) }],
    })
    let data = await getAllBusinessData()
    const receipt = await receivePurchaseOrder({
      purchaseOrderId: po.id,
      grnNumber: 'GRN-COST-1',
      receivedDate: '2026-12-21',
      sourceKey: 'supplier-note-cost-1',
      lines: [{ purchaseOrderLineId: data.purchaseOrderLines![0].id, receivedQty: 4 }],
    })
    await saveSupplierBill({
      supplierId: supplier.id,
      billNumber: 'BILL-COST-1',
      issueDate: '2026-12-21',
      amountMinor: money(4000),
      purchaseOrderId: po.id,
      goodsReceiptId: receipt.id,
    })
    const bill = (await getAllBusinessData()).supplierBills.find((item) => item.goodsReceiptId === receipt.id)!
    await allocateReceiptLandedCost({
      goodsReceiptId: receipt.id,
      sourceKey: 'freight-invoice-1',
      description: 'Inbound freight invoice',
      category: 'freight',
      amountMinor: money(100),
      method: 'by_quantity',
      supplierBillId: bill.id,
    })
    await allocateReceiptLandedCost({
      goodsReceiptId: receipt.id,
      sourceKey: 'customs-invoice-1',
      description: 'Customs invoice',
      category: 'customs',
      amountMinor: money(40),
      method: 'by_value',
    })
    await allocateReceiptLandedCost({
      goodsReceiptId: receipt.id,
      sourceKey: 'other-invoice-1',
      description: 'Handling and other costs',
      category: 'other',
      amountMinor: money(20),
      method: 'by_quantity',
    })
    data = await getAllBusinessData()
    const landedVariant = data.productVariants!.find((item) => item.id === variant.id)!
    expect(landedVariant.landedCost).toMatchObject({
      inboundTransportMinor: 1111,
      importCostMinor: 444,
      otherLandedCostMinor: 222,
    })
    expect(data.goodsReceiptLines!.find((line) => line.goodsReceiptId === receipt.id)?.allocatedLandedCostMinor).toBe(money(160))
    expect(data.productCostHistory.some((entry) => entry.goodsReceiptId === receipt.id && entry.landedUnitCostMinor === money(1040))).toBe(true)
    await expect(allocateReceiptLandedCost({
      goodsReceiptId: receipt.id,
      sourceKey: 'duplicate-other-1',
      description: 'Second handling invoice',
      category: 'other',
      amountMinor: money(5),
      method: 'by_quantity',
    })).rejects.toThrow('already allocated')

    const purchaseReturn = await recordPurchaseReturn({
      supplierId: supplier.id,
      goodsReceiptId: receipt.id,
      purchaseOrderId: po.id,
      productId: variant.productId,
      variantId: variant.id,
      locationId: location.id,
      quantity: 1,
      reason: 'One unit returned for a defect.',
      returnDate: '2026-12-22',
      supplierBillId: bill.id,
    })
    data = await getAllBusinessData()
    expect(purchaseReturn.totalCreditMinor).toBe(landedVariant.purchaseCostMinor + 1111 + 444 + 222)
    expect(data.stockBalances!.find((item) => item.variantId === variant.id && item.locationId === location.id)?.onHand).toBe(8)
    expect(supplierBillOutstanding(bill, data.paymentAllocations, data.ledgerAdjustments)).toBe(money(4000) - purchaseReturn.totalCreditMinor)
    expect(data.stockMovements.some((movement) => movement.kind === 'purchase_return' && movement.variantId === variant.id)).toBe(true)
  })

  it('preserves variants, purchases and location balances through backup restore', async () => {
    const { supplier, variants, location } = await createRetailFixture()
    const po = await savePurchaseOrder({
      poNumber: 'PO-BACKUP-1',
      supplierId: supplier.id,
      locationId: location.id,
      orderDate: '2026-12-20',
      currency: 'PKR',
      lines: [{ variantId: variants[0].id, orderedQty: 3, unitCostMinor: money(100) }],
    })
    const before = await getAllBusinessData()
    expect(before.purchaseOrders?.some((item) => item.id === po.id)).toBe(true)
    const restored = parseBackupFile(JSON.stringify(createBackupFile(before)))
    await replaceAllBusinessData(restored)
    const after = await getAllBusinessData()
    expect(after.productVariants?.some((variant) => variant.id === variants[0].id)).toBe(true)
    expect(after.purchaseOrders?.some((item) => item.id === po.id)).toBe(true)
    expect(after.stockBalances?.some((balance) => balance.variantId === variants[0].id && balance.onHand === 5)).toBe(true)
  })
})

describe('purchasing domain validation', () => {
  it('allocates integer landed-cost minor units exactly and rejects invalid manual shares', () => {
    expect(allocateLandedCosts([
      { key: 'a', receivedQty: 1, unitCostMinor: 100 },
      { key: 'b', receivedQty: 2, unitCostMinor: 100 },
    ], 101, 'by_quantity')).toEqual({ a: 33, b: 68 })
    expect(allocateLandedCosts([
      { key: 'a', receivedQty: 1, unitCostMinor: 100, manualAmountMinor: 40 },
      { key: 'b', receivedQty: 1, unitCostMinor: 100, manualAmountMinor: 60 },
    ], 100, 'manual')).toEqual({ a: 40, b: 60 })
    expect(() => allocateLandedCosts([{ key: 'a', receivedQty: 1, unitCostMinor: 100, manualAmountMinor: -1 }], 100, 'manual')).toThrow('non-negative')
  })

  it('validates aggregated receipt quantities and derives partial and complete PO status', () => {
    const po = {
      id: 'po',
      poNumber: 'PO-1',
      supplierId: 'supplier',
      locationId: 'location',
      orderDate: '2026-12-20',
      status: 'ordered' as const,
      currency: 'PKR' as const,
      expectedShippingMinor: 0,
      expectedOtherCostMinor: 0,
      provenance: 'manual' as const,
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    }
    const poLine = {
      id: 'line',
      purchaseOrderId: po.id,
      productId: 'product',
      variantId: 'variant',
      orderedQty: 5,
      receivedQty: 0,
      unitCostMinor: 100,
      discountMinor: 0,
    }
    expect(() => validateGoodsReceiptInput({
      po,
      poLines: [poLine],
      lines: [
        { purchaseOrderLineId: 'line', variantId: 'variant', receivedQty: 3 },
        { purchaseOrderLineId: 'line', variantId: 'variant', receivedQty: 3 },
      ],
      sourceKey: 'source',
      grnNumber: 'GRN-1',
      existingReceipts: [],
    })).toThrow('exceeds remaining')
    expect(derivePurchaseOrderStatus([{ ...poLine, receivedQty: 2 }], 'ordered')).toBe('partially_received')
    expect(derivePurchaseOrderStatus([{ ...poLine, receivedQty: 5 }], 'partially_received')).toBe('received')
  })
})


