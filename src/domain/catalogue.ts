import type {
  Product,
  ProductVariant,
  StockBalance,
  VariantAttributes,
} from '../types/data'

export function normalizeSku(sku: string): string {
  return sku.trim().toUpperCase()
}

export function normalizeBarcode(barcode: string | undefined): string | undefined {
  const trimmed = barcode?.trim()
  return trimmed ? trimmed : undefined
}

export function assertUniqueSku(
  sku: string,
  variants: ProductVariant[],
  excludeVariantId?: string,
): void {
  const normalized = normalizeSku(sku)
  if (!normalized) throw new Error('Variant SKU is required.')
  const conflict = variants.find(
    (variant) => variant.id !== excludeVariantId && normalizeSku(variant.sku) === normalized,
  )
  if (conflict) {
    throw new Error(`SKU "${sku.trim()}" is already assigned to another variant.`)
  }
}

export interface DuplicateSkuIssue {
  sku: string
  variantIds: string[]
  productIds: string[]
}

export function findDuplicateSkus(variants: ProductVariant[]): DuplicateSkuIssue[] {
  const bySku = new Map<string, ProductVariant[]>()
  for (const variant of variants) {
    const sku = normalizeSku(variant.sku)
    if (!sku) continue
    const list = bySku.get(sku) ?? []
    list.push(variant)
    bySku.set(sku, list)
  }
  return Array.from(bySku.entries())
    .filter(([, list]) => list.length > 1)
    .map(([sku, list]) => ({
      sku,
      variantIds: list.map((variant) => variant.id),
      productIds: list.map((variant) => variant.productId),
    }))
}

export interface DuplicateBarcodeIssue {
  barcode: string
  variantIds: string[]
  skus: string[]
}

export function findDuplicateBarcodes(variants: ProductVariant[]): DuplicateBarcodeIssue[] {
  const byBarcode = new Map<string, ProductVariant[]>()
  for (const variant of variants) {
    const code = normalizeBarcode(variant.barcode)
    if (!code) continue
    const list = byBarcode.get(code) ?? []
    list.push(variant)
    byBarcode.set(code, list)
  }
  const issues: DuplicateBarcodeIssue[] = []
  for (const [barcode, list] of byBarcode.entries()) {
    if (list.length > 1) {
      issues.push({
        barcode,
        variantIds: list.map((v) => v.id),
        skus: list.map((v) => v.sku),
      })
    }
  }
  return issues
}

export function availableToSell(balance: Pick<StockBalance, 'onHand' | 'reserved'>): number {
  return Math.max(0, balance.onHand - balance.reserved)
}

/**
 * Moving weighted-average inventory cost method (documented in FINANCIAL_CALCULATIONS.md).
 * Preserves current unit cost if total units <= 0.
 */
export function computeMovingWeightedAverageCost(
  currentOnHandUnits: number,
  currentUnitCostMinor: number,
  receivedUnits: number,
  receivedLandedUnitCostMinor: number,
): number {
  if (receivedUnits <= 0) return currentUnitCostMinor
  const safeExistingUnits = Math.max(0, currentOnHandUnits)
  const totalUnits = safeExistingUnits + receivedUnits
  if (totalUnits <= 0) return receivedLandedUnitCostMinor
  return Math.round(
    (safeExistingUnits * currentUnitCostMinor + receivedUnits * receivedLandedUnitCostMinor) / totalUnits,
  )
}

export function formatVariantDisplayName(attributes: VariantAttributes, fallback = 'Default'): string {
  const parts = [
    attributes.color,
    attributes.size,
    attributes.style,
    attributes.material,
    attributes.pack,
  ]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value))
  return parts.length ? parts.join(' / ') : fallback
}

export function generateVariantMatrixCombinations(axes: {
  colors?: string[]
  sizes?: string[]
  styles?: string[]
  materials?: string[]
  packs?: string[]
}): Array<{ displayName: string; attributes: VariantAttributes; skuSuffix: string }> {
  const clean = (values?: string[]) =>
    Array.from(new Map(
      (values ?? [])
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => [item.toLowerCase(), item]),
    ).values())

  const colors = clean(axes.colors)
  const sizes = clean(axes.sizes)
  const styles = clean(axes.styles)
  const materials = clean(axes.materials)
  const packs = clean(axes.packs)

  const colorList = colors.length ? colors : ['']
  const sizeList = sizes.length ? sizes : ['']
  const styleList = styles.length ? styles : ['']
  const materialList = materials.length ? materials : ['']
  const packList = packs.length ? packs : ['']

  const combos: Array<{ displayName: string; attributes: VariantAttributes; skuSuffix: string }> = []
  for (const color of colorList) {
    for (const size of sizeList) {
      for (const style of styleList) {
        for (const material of materialList) {
          for (const pack of packList) {
            const attributes: VariantAttributes = {
              ...(color ? { color } : {}),
              ...(size ? { size } : {}),
              ...(style ? { style } : {}),
              ...(material ? { material } : {}),
              ...(pack ? { pack } : {}),
            }
            const parts = [color, size, style, material, pack].filter(Boolean)
            const displayName = parts.length ? parts.join(' / ') : 'Default'
            const skuSuffix = parts
              .map((part) => part.replace(/[^A-Za-z0-9]+/g, '').toUpperCase())
              .filter(Boolean)
              .join('-')
            combos.push({ displayName, attributes, skuSuffix })
          }
        }
      }
    }
  }
  return combos
}

/**
 * Keeps parent Product summary fields synchronized with its child ProductVariants
 * so existing selectors and reports continue reading accurate stock & cost totals.
 */
export function syncParentProductFromVariants(
  product: Product,
  variants: ProductVariant[],
): Product {
  const childVariants = variants.filter((variant) => variant.productId === product.id)
  if (!childVariants.length) return product

  const activeVariants = childVariants.filter((variant) => variant.active)
  const sourceSet = activeVariants.length ? activeVariants : childVariants
  const primary = sourceSet[0]

  const totalPhysical = childVariants.reduce((sum, v) => sum + v.physicalStock, 0)
  const totalReserved = childVariants.reduce((sum, v) => sum + v.reservedStock, 0)
  const totalUnitsForAvg = sourceSet.reduce((sum, variant) => sum + Math.max(0, variant.physicalStock), 0)
  const weightedAverage = (value: (variant: ProductVariant) => number) =>
    totalUnitsForAvg > 0
      ? Math.round(sourceSet.reduce((sum, variant) => sum + Math.max(0, variant.physicalStock) * value(variant), 0) / totalUnitsForAvg)
      : value(primary)
  const avgPurchaseCost = weightedAverage((variant) => variant.purchaseCostMinor)
  const packagingCostMinor = weightedAverage((variant) => variant.packagingCostMinor)
  const deliveryCostMinor = weightedAverage((variant) => variant.deliveryCostMinor)
  const otherVariableCostMinor = weightedAverage((variant) => variant.otherVariableCostMinor)
  const landedCostKeys = [
    'importCostMinor',
    'inboundTransportMinor',
    'storageCostMinor',
    'outboundShippingMinor',
    'codFeeMinor',
    'paymentProcessingFeeMinor',
    'promotionCostMinor',
    'damagedStockLossMinor',
    'otherLandedCostMinor',
  ] as const
  const landedCost = Object.fromEntries(landedCostKeys.map((key) => [
    key,
    weightedAverage((variant) => variant.landedCost?.[key] ?? 0),
  ]))
  const totalVariable = avgPurchaseCost + packagingCostMinor + deliveryCostMinor + otherVariableCostMinor

  return {
    ...product,
    sku: childVariants.length === 1 ? primary.sku : product.sku,
    sellingPriceMinor: weightedAverage((variant) => variant.sellingPriceMinor),
    purchaseCostMinor: avgPurchaseCost,
    packagingCostMinor,
    deliveryCostMinor,
    otherVariableCostMinor,
    totalVariableCostMinor: totalVariable,
    landedCost,
    physicalStock: totalPhysical,
    reservedStock: totalReserved,
    reorderLevel: childVariants.reduce((sum, v) => sum + v.reorderLevel, 0),
    active: childVariants.some((v) => v.active),
    updatedAt: new Date().toISOString(),
  }
}

export interface BulkCatalogueRowInput {
  productName: string
  category?: string
  brand?: string
  sku: string
  barcode?: string
  color?: string
  size?: string
  sellingPriceMinor: number
  purchaseCostMinor: number
  packagingCostMinor: number
  deliveryCostMinor: number
  otherVariableCostMinor: number
  physicalStock: number
  reorderLevel: number
}

export function buildBarcodeLabelHtml(
  items: Array<{ productName: string; variantName: string; sku: string; barcode?: string; sellingPriceMinor: number }>,
): string {
  const esc = (text: string) =>
    text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch))

  const cards = items
    .map(
      (item) => `<div class="label">
        <strong>${esc(item.productName)}</strong>
        <div>${esc(item.variantName)}</div>
        <div class="code">SKU: ${esc(item.sku)}</div>
        ${item.barcode ? `<div class="barcode">BARCODE: ${esc(item.barcode)}</div>` : ''}
        <div class="price">PKR ${(item.sellingPriceMinor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })}</div>
      </div>`,
    )
    .join('')

  return `<!doctype html><html><head><meta charset="utf-8"><title>SKU &amp; Barcode Labels</title><style>
    body{font-family:system-ui,sans-serif;margin:18px;color:#111}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}
    .label{border:1px dashed #666;padding:10px 12px;border-radius:6px;font-size:12px;line-height:1.4;break-inside:avoid}
    .code,.barcode{font-family:monospace;font-size:11px;margin-top:4px}
    .price{font-weight:700;margin-top:6px;font-size:14px}
    @media print{button{display:none}}
  </style></head><body><button onclick="window.print()">Print labels</button><div class="grid">${cards}</div></body></html>`
}
