import {
  assertUniqueSku,
  normalizeBarcode,
  normalizeSku,
  syncParentProductFromVariants,
} from '../domain/catalogue'
import { getAllBusinessData, mutateBusinessDataAtomically } from './database'
import type {
  Location,
  Product,
  ProductVariant,
  RecordProvenance,
  SharedBusinessData,
  StockBalance,
  VariantAttributes,
} from '../types/data'

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`
const now = () => new Date().toISOString()

export interface ProductVariantDraft {
  id?: string
  displayName: string
  attributes: VariantAttributes
  sku: string
  barcode?: string
  sellingPriceMinor: number
  purchaseCostMinor: number
  packagingCostMinor: number
  deliveryCostMinor: number
  otherVariableCostMinor: number
  reorderLevel: number
  weightGrams?: number
  preferredSupplierId?: string
  initialStock?: number
  active?: boolean
}

export interface ProductFamilyDraft {
  id?: string
  name: string
  description?: string
  category?: string
  brand?: string
  defaultSupplierId?: string
  season?: string
  tags?: string[]
  imageUrls?: string[]
  variants: ProductVariantDraft[]
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative whole number.`)
  }
}

function ensureDefaultLocation(data: SharedBusinessData): Location {
  data.locations ??= []
  const defaultLocation = data.locations.find((location) => location.isDefault)
  if (defaultLocation) return defaultLocation
  const location = data.locations[0]
  if (location) {
    location.isDefault = true
    return location
  }
  const timestamp = now()
  const created: Location = {
    id: 'loc-main-shop',
    name: 'Main Shop',
    kind: 'shop',
    isDefault: true,
    active: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  data.locations.push(created)
  return created
}

function ensureStockBalance(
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

function syncVariantStock(data: SharedBusinessData, variant: ProductVariant): void {
  const balances = (data.stockBalances ?? []).filter((item) => item.variantId === variant.id)
  variant.physicalStock = balances.reduce((sum, item) => sum + item.onHand, 0)
  variant.reservedStock = balances.reduce((sum, item) => sum + item.reserved, 0)
}

function syncParent(data: SharedBusinessData, productId: string): void {
  const index = data.products.findIndex((product) => product.id === productId)
  if (index < 0) return
  data.products[index] = syncParentProductFromVariants(
    data.products[index],
    data.productVariants ?? [],
  )
}

function validateVariantDraft(draft: ProductVariantDraft): void {
  if (!draft.displayName.trim()) throw new Error('Variant name is required.')
  if (!normalizeSku(draft.sku)) throw new Error('Variant SKU is required.')
  for (const [label, value] of [
    ['Selling price', draft.sellingPriceMinor],
    ['Purchase cost', draft.purchaseCostMinor],
    ['Packaging cost', draft.packagingCostMinor],
    ['Delivery cost', draft.deliveryCostMinor],
    ['Other variable cost', draft.otherVariableCostMinor],
    ['Reorder point', draft.reorderLevel],
    ['Initial stock', draft.initialStock ?? 0],
  ] as const) {
    assertNonNegativeInteger(value, label)
  }
  if (draft.weightGrams !== undefined) assertNonNegativeInteger(draft.weightGrams, 'Weight')
}

function makeCostHistory(variant: ProductVariant, note: string) {
  return {
    id: createId('cost-history'),
    productId: variant.productId,
    variantId: variant.id,
    effectiveDate: now().slice(0, 10),
    purchaseCostMinor: variant.purchaseCostMinor,
    packagingCostMinor: variant.packagingCostMinor,
    deliveryCostMinor: variant.deliveryCostMinor,
    otherVariableCostMinor: variant.otherVariableCostMinor,
    landedUnitCostMinor: variant.purchaseCostMinor +
      (variant.landedCost?.importCostMinor ?? 0) +
      (variant.landedCost?.inboundTransportMinor ?? 0) +
      (variant.landedCost?.storageCostMinor ?? 0) +
      (variant.landedCost?.otherLandedCostMinor ?? 0),
    currency: 'PKR' as const,
    source: 'manual' as RecordProvenance,
    note,
  }
}

function addOpeningStockMovement(
  data: SharedBusinessData,
  variant: ProductVariant,
  locationId: string,
  quantity: number,
): void {
  if (quantity <= 0) return
  data.stockMovements.push({
    id: createId('stock-opening'),
    productId: variant.productId,
    variantId: variant.id,
    locationId,
    unitCostMinor: variant.purchaseCostMinor,
    quantity,
    kind: 'adjustment',
    sourceKey: `variant:${variant.id}:opening:${locationId}`,
    occurredAt: now(),
    note: 'Opening stock recorded when this SKU was added.',
    provenance: 'manual',
  })
}

export async function saveProductFamily(input: ProductFamilyDraft): Promise<Product> {
  return mutateBusinessDataAtomically(data => {
    data.productVariants ??= []
    data.stockBalances ??= []
    data.locations ??= []
    data.productCostHistory ??= []

    const name = input.name.trim()
    if (!name) throw new Error('Parent product name is required.')
    if (!input.variants.length) throw new Error('Add at least one sellable variant.')

    const existing = input.id ? data.products.find((product) => product.id === input.id) : undefined
    if (input.id && !existing) throw new Error('Parent product not found.')
    const productId = existing?.id ?? createId('product')
    const location = ensureDefaultLocation(data)
    for (const draft of input.variants) validateVariantDraft(draft)
    const draftSkuSet = new Set<string>()
    for (const draft of input.variants) {
      const sku = normalizeSku(draft.sku)
      if (draftSkuSet.has(sku)) throw new Error(`SKU "${draft.sku.trim()}" is repeated in this product matrix.`)
      draftSkuSet.add(sku)
      assertUniqueSku(sku, data.productVariants, draft.id)
    }

    if (input.defaultSupplierId && !data.suppliers.some((supplier) => supplier.id === input.defaultSupplierId)) {
      throw new Error('Default supplier was not found.')
    }

    const variants = [...data.productVariants]
    for (const draft of input.variants) {
      const existingVariant = draft.id
        ? variants.find((variant) => variant.id === draft.id)
        : undefined
      if (draft.id && (!existingVariant || existingVariant.productId !== productId)) {
        throw new Error('Variant does not belong to this parent product.')
      }
      if (draft.preferredSupplierId && !data.suppliers.some((supplier) => supplier.id === draft.preferredSupplierId)) {
        throw new Error('Variant supplier was not found.')
      }

      if (existingVariant) {
        const costsChanged = existingVariant.purchaseCostMinor !== draft.purchaseCostMinor ||
          existingVariant.packagingCostMinor !== draft.packagingCostMinor ||
          existingVariant.deliveryCostMinor !== draft.deliveryCostMinor ||
          existingVariant.otherVariableCostMinor !== draft.otherVariableCostMinor
        Object.assign(existingVariant, {
          displayName: draft.displayName.trim(),
          attributes: draft.attributes,
          sku: normalizeSku(draft.sku),
          barcode: normalizeBarcode(draft.barcode),
          sellingPriceMinor: draft.sellingPriceMinor,
          purchaseCostMinor: draft.purchaseCostMinor,
          packagingCostMinor: draft.packagingCostMinor,
          deliveryCostMinor: draft.deliveryCostMinor,
          otherVariableCostMinor: draft.otherVariableCostMinor,
          reorderLevel: draft.reorderLevel,
          weightGrams: draft.weightGrams,
          preferredSupplierId: draft.preferredSupplierId,
          active: draft.active ?? existingVariant.active,
          updatedAt: now(),
        })
        if (costsChanged) data.productCostHistory.push(makeCostHistory(existingVariant, 'Product variant cost updated.'))
      } else {
        const variant: ProductVariant = {
          id: createId('variant'),
          productId,
          displayName: draft.displayName.trim(),
          attributes: draft.attributes,
          sku: normalizeSku(draft.sku),
          barcode: normalizeBarcode(draft.barcode),
          currency: 'PKR',
          sellingPriceMinor: draft.sellingPriceMinor,
          purchaseCostMinor: draft.purchaseCostMinor,
          packagingCostMinor: draft.packagingCostMinor,
          deliveryCostMinor: draft.deliveryCostMinor,
          otherVariableCostMinor: draft.otherVariableCostMinor,
          reorderLevel: draft.reorderLevel,
          weightGrams: draft.weightGrams,
          preferredSupplierId: draft.preferredSupplierId ?? input.defaultSupplierId,
          physicalStock: draft.initialStock ?? 0,
          reservedStock: 0,
          active: draft.active ?? true,
          provenance: 'manual',
          createdAt: now(),
          updatedAt: now(),
        }
        variants.push(variant)
        const balance = ensureStockBalance(data, variant, location.id)
        balance.onHand = variant.physicalStock
        balance.updatedAt = now()
        addOpeningStockMovement(data, variant, location.id, variant.physicalStock)
        data.productCostHistory.push(makeCostHistory(variant, 'Initial product variant cost recorded.'))
      }
    }
    data.productVariants = variants

    const children = variants.filter((variant) => variant.productId === productId)
    const primary = children[0]
    if (!primary) throw new Error('Add at least one sellable variant.')
    const totalPhysical = children.reduce((sum, variant) => sum + variant.physicalStock, 0)
    const totalReserved = children.reduce((sum, variant) => sum + variant.reservedStock, 0)
    const totalVariableCostMinor = primary.purchaseCostMinor + primary.packagingCostMinor +
      primary.deliveryCostMinor + primary.otherVariableCostMinor
    const saved = {
      ...(existing ?? {
        id: productId,
        currency: 'PKR' as const,
        openingStock: totalPhysical,
        physicalStock: totalPhysical,
        reservedStock: totalReserved,
        provenance: 'manual' as const,
        updatedAt: now(),
      }),
      sku: primary.sku,
      name,
      sellingPriceMinor: primary.sellingPriceMinor,
      purchaseCostMinor: primary.purchaseCostMinor,
      packagingCostMinor: primary.packagingCostMinor,
      deliveryCostMinor: primary.deliveryCostMinor,
      otherVariableCostMinor: primary.otherVariableCostMinor,
      totalVariableCostMinor,
      physicalStock: totalPhysical,
      reservedStock: totalReserved,
      reorderLevel: children.reduce((sum, variant) => sum + variant.reorderLevel, 0),
      active: children.some((variant) => variant.active),
      description: input.description?.trim() || undefined,
      category: input.category?.trim() || undefined,
      brand: input.brand?.trim() || undefined,
      defaultSupplierId: input.defaultSupplierId,
      season: input.season?.trim() || undefined,
      tags: input.tags?.map((tag) => tag.trim()).filter(Boolean) ?? [],
      imageUrls: input.imageUrls?.map((url) => url.trim()).filter(Boolean) ?? [],
      updatedAt: now(),
    }
    if (existing) {
      data.products = data.products.map((product) => product.id === existing.id ? saved : product)
    } else {
      data.products.push(saved)
    }
    syncParent(data, productId)
    return data.products.find((product) => product.id === productId)!
  })
}

export async function updateParentProductMetadata(input: {
  productId: string
  name: string
  description?: string
  category?: string
  brand?: string
  defaultSupplierId?: string
  season?: string
  tags?: string[]
  imageUrls?: string[]
}): Promise<Product> {
  return mutateBusinessDataAtomically(data => {
    const product = data.products.find((item) => item.id === input.productId)
    if (!product) throw new Error('Parent product not found.')
    const name = input.name.trim()
    if (!name) throw new Error('Parent product name is required.')
    if (input.defaultSupplierId && !data.suppliers.some((supplier) => supplier.id === input.defaultSupplierId)) {
      throw new Error('Default supplier was not found.')
    }
    Object.assign(product, {
      name,
      description: input.description?.trim() || undefined,
      category: input.category?.trim() || undefined,
      brand: input.brand?.trim() || undefined,
      defaultSupplierId: input.defaultSupplierId,
      season: input.season?.trim() || undefined,
      tags: input.tags?.map((tag) => tag.trim()).filter(Boolean) ?? [],
      imageUrls: input.imageUrls?.map((url) => url.trim()).filter(Boolean) ?? [],
      updatedAt: now(),
    })
    return product
  })
}

export async function updateProductVariant(
  variantId: string,
  input: Omit<ProductVariantDraft, 'id' | 'initialStock'>,
): Promise<ProductVariant> {
  return mutateBusinessDataAtomically(data => {
    const variant = data.productVariants?.find((item) => item.id === variantId)
    if (!variant) throw new Error('Product variant not found.')
    const draft: ProductVariantDraft = { ...input, id: variantId }
    validateVariantDraft(draft)
    assertUniqueSku(input.sku, data.productVariants ?? [], variantId)
    if (input.preferredSupplierId && !data.suppliers.some((supplier) => supplier.id === input.preferredSupplierId)) {
      throw new Error('Variant supplier was not found.')
    }
    const costsChanged = variant.purchaseCostMinor !== input.purchaseCostMinor ||
      variant.packagingCostMinor !== input.packagingCostMinor ||
      variant.deliveryCostMinor !== input.deliveryCostMinor ||
      variant.otherVariableCostMinor !== input.otherVariableCostMinor
    Object.assign(variant, {
      displayName: input.displayName.trim(),
      attributes: input.attributes,
      sku: normalizeSku(input.sku),
      barcode: normalizeBarcode(input.barcode),
      sellingPriceMinor: input.sellingPriceMinor,
      purchaseCostMinor: input.purchaseCostMinor,
      packagingCostMinor: input.packagingCostMinor,
      deliveryCostMinor: input.deliveryCostMinor,
      otherVariableCostMinor: input.otherVariableCostMinor,
      reorderLevel: input.reorderLevel,
      weightGrams: input.weightGrams,
      preferredSupplierId: input.preferredSupplierId,
      active: input.active ?? variant.active,
      updatedAt: now(),
    })
    if (costsChanged) {
      data.productCostHistory.push(makeCostHistory(variant, 'Product variant cost updated.'))
    }
    syncParent(data, variant.productId)
    return variant
  })
}

export interface BulkVariantUpdate {
  sku: string
  sellingPriceMinor?: number
  purchaseCostMinor?: number
  packagingCostMinor?: number
  deliveryCostMinor?: number
  otherVariableCostMinor?: number
  reorderLevel?: number
  barcode?: string
}

export async function bulkUpdateProductVariants(updates: BulkVariantUpdate[]): Promise<number> {
  if (!updates.length) throw new Error('No variant updates were supplied.')
  return mutateBusinessDataAtomically(data => {
    const variants = data.productVariants ?? []
    const seenSkus = new Set<string>()
    const resolved = updates.map((update) => {
      const sku = normalizeSku(update.sku)
      if (!sku) throw new Error('Every bulk update row must include a SKU.')
      if (seenSkus.has(sku)) throw new Error(`SKU "${update.sku}" appears more than once in the import.`)
      seenSkus.add(sku)
      const matches = variants.filter((item) => normalizeSku(item.sku) === sku)
      if (matches.length > 1) {
        throw new Error(`SKU "${update.sku}" matches multiple existing variants; resolve the duplicate SKU before bulk editing.`)
      }
      const variant = matches[0]
      if (!variant) throw new Error(`SKU "${update.sku}" was not found; bulk edit does not create new products.`)
      for (const [label, value] of [
        ['Selling price', update.sellingPriceMinor],
        ['Purchase cost', update.purchaseCostMinor],
        ['Packaging cost', update.packagingCostMinor],
        ['Delivery cost', update.deliveryCostMinor],
        ['Other variable cost', update.otherVariableCostMinor],
        ['Reorder point', update.reorderLevel],
      ] as const) {
        if (value !== undefined) assertNonNegativeInteger(value, label)
      }
      return { update, variant }
    })

    const touchedProducts = new Set<string>()
    for (const { update, variant } of resolved) {
      const costsChanged = (update.purchaseCostMinor !== undefined && update.purchaseCostMinor !== variant.purchaseCostMinor) ||
        (update.packagingCostMinor !== undefined && update.packagingCostMinor !== variant.packagingCostMinor) ||
        (update.deliveryCostMinor !== undefined && update.deliveryCostMinor !== variant.deliveryCostMinor) ||
        (update.otherVariableCostMinor !== undefined && update.otherVariableCostMinor !== variant.otherVariableCostMinor)
      Object.assign(variant, {
        ...(update.sellingPriceMinor !== undefined ? { sellingPriceMinor: update.sellingPriceMinor } : {}),
        ...(update.purchaseCostMinor !== undefined ? { purchaseCostMinor: update.purchaseCostMinor } : {}),
        ...(update.packagingCostMinor !== undefined ? { packagingCostMinor: update.packagingCostMinor } : {}),
        ...(update.deliveryCostMinor !== undefined ? { deliveryCostMinor: update.deliveryCostMinor } : {}),
        ...(update.otherVariableCostMinor !== undefined ? { otherVariableCostMinor: update.otherVariableCostMinor } : {}),
        ...(update.reorderLevel !== undefined ? { reorderLevel: update.reorderLevel } : {}),
        ...(update.barcode !== undefined ? { barcode: normalizeBarcode(update.barcode) } : {}),
        updatedAt: now(),
      })
      if (costsChanged) data.productCostHistory.push(makeCostHistory(variant, 'Variant cost updated through bulk catalogue edit.'))
      touchedProducts.add(variant.productId)
    }
    for (const productId of touchedProducts) syncParent(data, productId)
    return resolved.length
  })
}

export async function adjustStockBalance(input: {
  variantId: string
  locationId: string
  quantityChange: number
  note: string
}): Promise<StockBalance> {
  return mutateBusinessDataAtomically(data => {
    const variant = data.productVariants?.find((item) => item.id === input.variantId)
    if (!variant) throw new Error('Product variant not found.')
    const location = data.locations?.find((item) => item.id === input.locationId && item.active)
    if (!location) throw new Error('Active stock location not found.')
    if (!Number.isInteger(input.quantityChange) || input.quantityChange === 0) {
      throw new Error('Stock adjustment must be a non-zero whole number.')
    }
    if (!input.note.trim()) throw new Error('Explain the reason for this stock adjustment.')

    const balance = ensureStockBalance(data, variant, location.id)
    const nextOnHand = balance.onHand + input.quantityChange
    if (nextOnHand < balance.reserved) throw new Error('Stock adjustment cannot reduce on-hand stock below reserved units.')
    balance.onHand = nextOnHand
    balance.updatedAt = now()
    syncVariantStock(data, variant)
    syncParent(data, variant.productId)
    data.stockMovements.push({
      id: createId('stock-adjustment'),
      productId: variant.productId,
      variantId: variant.id,
      locationId: location.id,
      unitCostMinor: variant.purchaseCostMinor,
      quantity: Math.abs(input.quantityChange),
      kind: 'adjustment',
      sourceKey: `variant:${variant.id}:adjustment:${crypto.randomUUID()}`,
      occurredAt: now(),
      note: input.note.trim(),
      provenance: 'manual',
    })
    return balance
  })
}

export async function saveLocation(input: {
  id?: string
  name: string
  kind: Location['kind']
  isDefault?: boolean
}): Promise<Location> {
  const name = input.name.trim()
  if (!name) throw new Error('Location name is required.')
  return mutateBusinessDataAtomically(data => {
    data.locations ??= []
    const existing = input.id ? data.locations.find((location) => location.id === input.id) : undefined
    if (input.id && !existing) throw new Error('Stock location not found.')
    if (data.locations.some((location) => location.id !== existing?.id && location.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A location with that name already exists.')
    }
    if (input.isDefault) {
      data.locations.forEach((location) => { location.isDefault = false })
    }
    const location: Location = existing
      ? { ...existing, name, kind: input.kind, isDefault: input.isDefault ?? existing.isDefault, updatedAt: now() }
      : {
        id: createId('location'),
        name,
        kind: input.kind,
        isDefault: input.isDefault ?? data.locations.length === 0,
        active: true,
        createdAt: now(),
        updatedAt: now(),
      }
    if (existing) {
      data.locations = data.locations.map((item) => item.id === location.id ? location : item)
    } else {
      data.locations.push(location)
    }
    for (const variant of data.productVariants ?? []) {
      ensureStockBalance(data, variant, location.id)
    }
    return location
  })
}

export async function lookupVariantByBarcode(barcode: string): Promise<ProductVariant[]> {
  const normalized = normalizeBarcode(barcode)
  if (!normalized) return []
  const data = await getAllBusinessData()
  return (data.productVariants ?? []).filter((variant) => normalizeBarcode(variant.barcode) === normalized)
}

