import type {
  Location,
  ProductVariant,
  SharedBusinessData,
  StockBalance,
} from '../types/data'

export const DEFAULT_LOCATION_ID = 'loc-main-shop'

export interface MigrationReport {
  migratedProducts: number
  createdVariants: number
  createdStockBalances: number
  createdCostHistoryEntries: number
  backfilledOrderItems: number
  backfilledInvoiceLines: number
  backfilledMovements: number
  backfilledCostHistory: number
  productToVariantMap: Record<string, string>
}

export interface MigrationOutcome {
  data: SharedBusinessData
  report: MigrationReport
}

/**
 * Losslessly upgrades a pre-variant SharedBusinessData snapshot (where each
 * Product record represents a single SKU) into parent Product + ProductVariant
 * + Location + StockBalance without deleting or overwriting historical records.
 *
 * Safe to run repeatedly (idempotent).
 */
export function migrateSharedBusinessData(input: SharedBusinessData): MigrationOutcome {
  const now = new Date().toISOString()
  const locations: Location[] = [...(input.locations ?? [])]
  let defaultLocation = locations.find((loc) => loc.isDefault) ?? locations[0]
  if (defaultLocation && !defaultLocation.isDefault) {
    defaultLocation = { ...defaultLocation, isDefault: true }
    locations[locations.findIndex((loc) => loc.id === defaultLocation?.id)] = defaultLocation
  }

  if (!defaultLocation && (input.businessProfiles.length > 0 || input.products.length > 0)) {
    defaultLocation = {
      id: DEFAULT_LOCATION_ID,
      name: 'Main Shop',
      kind: 'shop',
      isDefault: true,
      active: true,
      createdAt: input.businessProfiles[0]?.createdAt ?? now,
      updatedAt: now,
    }
    locations.push(defaultLocation)
  }

  const productVariants: ProductVariant[] = [...(input.productVariants ?? [])]
  const stockBalances: StockBalance[] = [...(input.stockBalances ?? [])]
  const stockMovements = [...input.stockMovements]
  const orderItems = [...input.orderItems]
  const invoiceLines = [...input.invoiceLines]
  const productCostHistory = [...input.productCostHistory]

  const productToVariantMap: Record<string, string> = {}
  let migratedProducts = 0
  let createdVariants = 0
  let createdStockBalances = 0
  let createdCostHistoryEntries = 0

  for (const product of input.products) {
    const existingVariants = productVariants.filter((variant) => variant.productId === product.id)
    let primaryVariant = existingVariants[0]

    if (!primaryVariant) {
      migratedProducts += 1
      createdVariants += 1
      primaryVariant = {
        id: `variant-${product.id}`,
        productId: product.id,
        displayName: 'Default',
        attributes: {},
        sku: product.sku,
        currency: 'PKR',
        sellingPriceMinor: product.sellingPriceMinor,
        purchaseCostMinor: product.purchaseCostMinor,
        packagingCostMinor: product.packagingCostMinor,
        deliveryCostMinor: product.deliveryCostMinor,
        otherVariableCostMinor: product.otherVariableCostMinor,
        landedCost: product.landedCost,
        costMethod: product.costMethod ?? 'moving_weighted_average',
        reorderLevel: product.reorderLevel,
        preferredSupplierId: product.defaultSupplierId,
        physicalStock: product.physicalStock,
        reservedStock: product.reservedStock,
        active: product.active,
        provenance: product.provenance,
        createdAt: product.updatedAt || now,
        updatedAt: product.updatedAt || now,
      }
      productVariants.push(primaryVariant)
    }

    productToVariantMap[product.id] = primaryVariant.id

    if (defaultLocation) {
      for (const variant of existingVariants.length ? existingVariants : [primaryVariant]) {
        const hasBalance = stockBalances.some(
          (bal) => bal.variantId === variant.id && bal.locationId === defaultLocation.id,
        )
        if (!hasBalance) {
          createdStockBalances += 1
          stockBalances.push({
            id: `bal-${variant.id}-${defaultLocation.id}`,
            variantId: variant.id,
            productId: product.id,
            locationId: defaultLocation.id,
            onHand: variant.physicalStock,
            reserved: variant.reservedStock,
            incoming: 0,
            inTransit: 0,
            damagedQuarantined: 0,
            returnedAwaitingInspection: 0,
            updatedAt: variant.updatedAt || now,
          })
        }
      }
    }

    if (!productCostHistory.some((entry) => entry.productId === product.id)) {
      createdCostHistoryEntries += 1
      const landedCost = product.landedCost
      productCostHistory.push({
        id: `cost-mig-${product.id}`,
        productId: product.id,
        variantId: primaryVariant.id,
        effectiveDate: (product.updatedAt || now).slice(0, 10),
        purchaseCostMinor: product.purchaseCostMinor,
        packagingCostMinor: product.packagingCostMinor,
        deliveryCostMinor: product.deliveryCostMinor,
        otherVariableCostMinor: product.otherVariableCostMinor,
        landedUnitCostMinor:
          product.purchaseCostMinor +
          (landedCost?.importCostMinor ?? 0) +
          (landedCost?.inboundTransportMinor ?? 0) +
          (landedCost?.storageCostMinor ?? 0) +
          (landedCost?.otherLandedCostMinor ?? 0),
        currency: 'PKR',
        source: 'calculated',
        note: 'Opening cost snapshot created during catalogue migration.',
      })
    }

    // If a product has verified physical stock but zero prior movements, document its opening balance once.
    const hasAnyMovement = stockMovements.some((movement) => movement.productId === product.id)
    if (!hasAnyMovement && product.physicalStock > 0) {
      stockMovements.push({
        id: `stock-mig-${product.id}`,
        productId: product.id,
        variantId: primaryVariant.id,
        locationId: defaultLocation?.id,
        unitCostMinor: product.purchaseCostMinor,
        quantity: product.physicalStock,
        kind: 'adjustment',
        sourceKey: `migration:${product.id}:opening`,
        occurredAt: product.updatedAt || now,
        note: 'Opening stock preserved during parent-product & variant migration.',
        provenance: product.provenance,
      })
    }
  }

  let backfilledOrderItems = 0
  for (let idx = 0; idx < orderItems.length; idx += 1) {
    const item = orderItems[idx]
    if (!item.variantId && productToVariantMap[item.productId]) {
      const variant = productVariants.find((v) => v.id === productToVariantMap[item.productId])
      orderItems[idx] = {
        ...item,
        variantId: productToVariantMap[item.productId],
        locationId: item.locationId ?? defaultLocation?.id,
        sku: item.sku ?? variant?.sku,
      }
      backfilledOrderItems += 1
    } else if (!item.locationId && defaultLocation) {
      orderItems[idx] = { ...item, locationId: defaultLocation.id }
    }
  }

  let backfilledInvoiceLines = 0
  for (let idx = 0; idx < invoiceLines.length; idx += 1) {
    const line = invoiceLines[idx]
    const productId = line.productId
    if (productId && !line.variantId && productToVariantMap[productId]) {
      const variant = productVariants.find((v) => v.id === productToVariantMap[productId])
      invoiceLines[idx] = {
        ...line,
        variantId: productToVariantMap[productId],
        sku: line.sku ?? variant?.sku,
      }
      backfilledInvoiceLines += 1
    }
  }

  let backfilledMovements = 0
  for (let idx = 0; idx < stockMovements.length; idx += 1) {
    const movement = stockMovements[idx]
    if (!movement.variantId && productToVariantMap[movement.productId]) {
      stockMovements[idx] = {
        ...movement,
        variantId: productToVariantMap[movement.productId],
        locationId: movement.locationId ?? defaultLocation?.id,
      }
      backfilledMovements += 1
    }
  }

  let backfilledCostHistory = 0
  for (let idx = 0; idx < productCostHistory.length; idx += 1) {
    const entry = productCostHistory[idx]
    if (!entry.variantId && productToVariantMap[entry.productId]) {
      productCostHistory[idx] = {
        ...entry,
        variantId: productToVariantMap[entry.productId],
        landedUnitCostMinor: entry.landedUnitCostMinor ?? entry.purchaseCostMinor,
      }
      backfilledCostHistory += 1
    }
  }

  return {
    data: {
      ...input,
      locations,
      productVariants,
      stockBalances,
      stockMovements,
      orderItems,
      invoiceLines,
      productCostHistory,
      purchaseOrders: input.purchaseOrders ?? [],
      purchaseOrderLines: input.purchaseOrderLines ?? [],
      goodsReceipts: input.goodsReceipts ?? [],
      goodsReceiptLines: input.goodsReceiptLines ?? [],
      landedCostAllocations: input.landedCostAllocations ?? [],
      purchaseReturns: input.purchaseReturns ?? [],
    },
    report: {
      migratedProducts,
      createdVariants,
      createdStockBalances,
      createdCostHistoryEntries,
      backfilledOrderItems,
      backfilledInvoiceLines,
      backfilledMovements,
      backfilledCostHistory,
      productToVariantMap,
    },
  }
}

export function createPreMigrationSnapshot(data: SharedBusinessData): string {
  return JSON.stringify(data)
}

export function restoreRollbackSnapshot(snapshotJson: string): SharedBusinessData {
  const parsed = JSON.parse(snapshotJson) as SharedBusinessData
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.products)) {
    throw new Error('Invalid rollback snapshot.')
  }
  return parsed
}
