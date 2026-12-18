export interface ProfitabilityProductInput {
  id: string
  name: string
  sellingPriceMinor: number
  discountMinor: number
  purchaseCostMinor: number
  packagingCostMinor: number
  deliveryCostMinor: number
  paymentFeeMinor: number
  otherVariableCostMinor: number
  mixPercent: number
  included: boolean
}

export interface ProfitabilityInputs {
  products: ProfitabilityProductInput[]
  monthlyFixedCostMinor: number
  targetProfitMinor: number
  plannedMonthlyUnits: number
}

export interface ProductContribution {
  id: string
  name: string
  mixPercent: number
  normalizedMixPercent: number
  sellingPriceMinor: number
  discountMinor: number
  effectiveSellingPriceMinor: number
  variableCostMinor: number
  contributionMinor: number
  contributionMarginPercent: number | null
  weightedSellingPriceMinor: number
  weightedVariableCostMinor: number
  weightedContributionMinor: number
}

export interface ProfitabilityResult {
  products: ProductContribution[]
  mixTotalPercent: number
  weightedSellingPriceMinor: number
  weightedVariableCostMinor: number
  weightedContributionMinor: number
  contributionMarginPercent: number | null
  monthlyFixedCostMinor: number
  targetProfitMinor: number
  breakEvenEquivalentUnits: number | null
  breakEvenWholeUnits: number | null
  breakEvenRevenueMinor: number | null
  targetProfitEquivalentUnits: number | null
  targetProfitWholeUnits: number | null
  plannedMonthlyUnits: number
  marginOfSafetyUnits: number | null
  marginOfSafetyPercent: number | null
  estimatedOperatingProfitMinor: number | null
  issues: string[]
}

export interface WholeMixIllustration {
  units: number
  allocations: Array<{ id: string; name: string; quantity: number }>
  revenueMinor: number
  variableCostMinor: number
  contributionMinor: number
  operatingProfitMinor: number
}

const safeNumber = (value: number) => Number.isFinite(value) ? value : 0
const ceilWithPrecision = (value: number) => Math.ceil(value - 1e-10)

export function calculateProfitability(inputs: ProfitabilityInputs): ProfitabilityResult {
  const selected = inputs.products.filter((product) => product.included)
  const mixTotalPercent = selected.reduce((sum, product) => sum + Math.max(0, safeNumber(product.mixPercent)), 0)
  const issues: string[] = []
  if (selected.length === 0) issues.push('Select at least one product to calculate profitability.')
  if (selected.some((product) => product.sellingPriceMinor <= 0)) issues.push('Selected product prices must be greater than zero.')
  if (selected.some((product) => [product.discountMinor, product.purchaseCostMinor, product.packagingCostMinor, product.deliveryCostMinor, product.paymentFeeMinor, product.otherVariableCostMinor].some((cost) => cost < 0))) issues.push('Discounts and variable costs cannot be negative.')
  if (selected.some((product) => product.discountMinor >= product.sellingPriceMinor)) issues.push('Discounts must be less than the selling price.')
  if (selected.some((product) => product.mixPercent < 0)) issues.push('Sales mix percentages cannot be negative.')
  if (selected.length > 0 && mixTotalPercent <= 0) issues.push('Enter a sales mix greater than zero for selected products.')
  if (inputs.monthlyFixedCostMinor < 0) issues.push('Monthly fixed expenses cannot be negative.')
  if (inputs.targetProfitMinor < 0) issues.push('Target profit cannot be negative.')
  if (inputs.plannedMonthlyUnits < 0) issues.push('Planned monthly units cannot be negative.')

  const usableMix = mixTotalPercent > 0 ? mixTotalPercent : 1
  const products = selected.map((product) => {
    const effectiveSellingPriceMinor = product.sellingPriceMinor - Math.max(0, product.discountMinor)
    const variableCostMinor = product.purchaseCostMinor + product.packagingCostMinor + product.deliveryCostMinor + product.paymentFeeMinor + product.otherVariableCostMinor
    const contributionMinor = effectiveSellingPriceMinor - variableCostMinor
    const mix = Math.max(0, safeNumber(product.mixPercent)) / usableMix
    return {
      id: product.id,
      name: product.name,
      mixPercent: product.mixPercent,
      normalizedMixPercent: mix * 100,
      sellingPriceMinor: product.sellingPriceMinor,
      discountMinor: product.discountMinor,
      effectiveSellingPriceMinor,
      variableCostMinor,
      contributionMinor,
      contributionMarginPercent: effectiveSellingPriceMinor > 0 ? contributionMinor / effectiveSellingPriceMinor * 100 : null,
      weightedSellingPriceMinor: effectiveSellingPriceMinor * mix,
      weightedVariableCostMinor: variableCostMinor * mix,
      weightedContributionMinor: contributionMinor * mix,
    }
  })

  const weightedSellingPriceMinor = products.reduce((sum, product) => sum + product.weightedSellingPriceMinor, 0)
  const weightedVariableCostMinor = products.reduce((sum, product) => sum + product.weightedVariableCostMinor, 0)
  const weightedContributionMinor = products.reduce((sum, product) => sum + product.weightedContributionMinor, 0)
  const contributionMarginPercent = weightedSellingPriceMinor > 0 ? weightedContributionMinor / weightedSellingPriceMinor * 100 : null
  const viable = selected.length > 0 && mixTotalPercent > 0 && weightedContributionMinor > 0 && issues.length === 0
  const breakEvenEquivalentUnits = viable ? inputs.monthlyFixedCostMinor / weightedContributionMinor : null
  const targetProfitEquivalentUnits = viable ? (inputs.monthlyFixedCostMinor + inputs.targetProfitMinor) / weightedContributionMinor : null
  const breakEvenWholeUnits = breakEvenEquivalentUnits === null ? null : ceilWithPrecision(breakEvenEquivalentUnits)
  const targetProfitWholeUnits = targetProfitEquivalentUnits === null ? null : ceilWithPrecision(targetProfitEquivalentUnits)
  const breakEvenRevenueMinor = breakEvenEquivalentUnits === null ? null : Math.round(breakEvenEquivalentUnits * weightedSellingPriceMinor)
  const marginOfSafetyUnits = breakEvenEquivalentUnits === null ? null : inputs.plannedMonthlyUnits - breakEvenEquivalentUnits
  const marginOfSafetyPercent = inputs.plannedMonthlyUnits > 0 && marginOfSafetyUnits !== null
    ? marginOfSafetyUnits / inputs.plannedMonthlyUnits * 100
    : null
  const estimatedOperatingProfitMinor = viable
    ? inputs.plannedMonthlyUnits * weightedContributionMinor - inputs.monthlyFixedCostMinor
    : null

  if (selected.length > 0 && weightedContributionMinor <= 0) issues.push('Weighted contribution must be positive to calculate break-even or target-profit units.')

  return {
    products,
    mixTotalPercent,
    weightedSellingPriceMinor,
    weightedVariableCostMinor,
    weightedContributionMinor,
    contributionMarginPercent,
    monthlyFixedCostMinor: inputs.monthlyFixedCostMinor,
    targetProfitMinor: inputs.targetProfitMinor,
    breakEvenEquivalentUnits,
    breakEvenWholeUnits,
    breakEvenRevenueMinor,
    targetProfitEquivalentUnits,
    targetProfitWholeUnits,
    plannedMonthlyUnits: inputs.plannedMonthlyUnits,
    marginOfSafetyUnits,
    marginOfSafetyPercent,
    estimatedOperatingProfitMinor,
    issues,
  }
}

export function sumMixQuantities(products: Array<{ quantity: number }>): number {
  return products.reduce((sum, product) => sum + Math.max(0, product.quantity), 0)
}

export function roundMixUnits(totalUnits: number, mix: Array<{ id: string; mixPercent: number }>): Array<{ id: string; quantity: number }> {
  const totalMix = mix.reduce((sum, item) => sum + Math.max(0, item.mixPercent), 0)
  if (totalUnits <= 0 || totalMix <= 0) return mix.map(({ id }) => ({ id, quantity: 0 }))
  const raw = mix.map((item) => ({ id: item.id, exact: totalUnits * Math.max(0, item.mixPercent) / totalMix }))
  const allocation = raw.map(({ id, exact }) => ({ id, quantity: Math.floor(exact), fraction: exact - Math.floor(exact) }))
  let remainder = Math.max(0, Math.round(totalUnits) - allocation.reduce((sum, item) => sum + item.quantity, 0))
  allocation.sort((a, b) => b.fraction - a.fraction)
  for (let index = 0; index < allocation.length && remainder > 0; index += 1, remainder -= 1) allocation[index].quantity += 1
  return allocation.map(({ id, quantity }) => ({ id, quantity }))
}

export function calculateWholeMixIllustration(
  result: ProfitabilityResult,
  units: number,
  monthlyFixedCostMinor = result.monthlyFixedCostMinor,
): WholeMixIllustration {
  const roundedUnits = Math.max(0, Math.round(units))
  const quantities = roundMixUnits(roundedUnits, result.products.map((product) => ({ id: product.id, mixPercent: product.normalizedMixPercent })))
  const allocations = quantities.map((item) => ({
    ...item,
    name: result.products.find((product) => product.id === item.id)?.name ?? item.id,
  }))
  const revenueMinor = allocations.reduce((sum, item) => sum + (result.products.find((product) => product.id === item.id)?.effectiveSellingPriceMinor ?? 0) * item.quantity, 0)
  const variableCostMinor = allocations.reduce((sum, item) => sum + (result.products.find((product) => product.id === item.id)?.variableCostMinor ?? 0) * item.quantity, 0)
  const contributionMinor = revenueMinor - variableCostMinor
  return {
    units: roundedUnits,
    allocations,
    revenueMinor,
    variableCostMinor,
    contributionMinor,
    operatingProfitMinor: contributionMinor - monthlyFixedCostMinor,
  }
}

function greatestCommonDivisor(left: number, right: number): number {
  let a = Math.abs(left)
  let b = Math.abs(right)
  while (b !== 0) [a, b] = [b, a % b]
  return a
}

export function nextExactMixUnits(minimumUnits: number, mix: Array<{ mixPercent: number }>): number {
  const weights = mix.map((item) => Math.max(0, Math.round(item.mixPercent * 100)))
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
  if (totalWeight <= 0) return Math.max(0, Math.ceil(minimumUnits))
  const divisor = weights.reduce((gcd, weight) => weight > 0 ? greatestCommonDivisor(gcd, weight) : gcd, 0)
  const exactStep = totalWeight / Math.max(divisor, 1)
  return Math.ceil(Math.max(0, minimumUnits) / exactStep) * exactStep
}
