import type { Product, ProductCostHistory, ProductVariant } from '../types/data'

/**
 * Resolve the latest recorded cost on or before the sale's business date.
 * A variant never borrows a sibling's costs. Legacy rows with no history
 * retain the existing catalogue estimate; future-only history is unavailable.
 * Conflicting same-day snapshots lack intraday ordering and are unavailable.
 */
export function resolveSaleCost(
  product: Product | undefined,
  variant: ProductVariant | undefined,
  history: ProductCostHistory[],
  saleDate: string,
) {
  const matching = history.filter((row) => row.currency === 'PKR' && row.productId === (variant?.productId ?? product?.id)
    && (variant ? row.variantId === variant.id : !row.variantId))
  const dated = matching.filter((row) => row.effectiveDate.slice(0, 10) <= saleDate.slice(0, 10))
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
  const candidates = dated.filter((row) => row.effectiveDate.slice(0, 10) === dated[0]?.effectiveDate.slice(0, 10))
  const fingerprint = (row: ProductCostHistory) => JSON.stringify([row.purchaseCostMinor, row.packagingCostMinor, row.deliveryCostMinor, row.otherVariableCostMinor, row.landedCost])
  const latest = candidates.length && new Set(candidates.map(fingerprint)).size === 1 ? candidates[0] : undefined
  const source = latest ?? (matching.length === 0 ? variant ?? product : undefined)
  return {
    purchaseCostMinor: source?.purchaseCostMinor ?? 0,
    packagingCostMinor: source?.packagingCostMinor ?? 0,
    deliveryCostMinor: source?.deliveryCostMinor ?? 0,
    otherVariableCostMinor: source?.otherVariableCostMinor ?? 0,
    landedCost: source?.landedCost,
    basis: latest ? 'historical' as const : source ? 'catalogue_estimate' as const : 'unavailable' as const,
  }
}
