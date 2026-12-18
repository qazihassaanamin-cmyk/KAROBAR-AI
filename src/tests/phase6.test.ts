import { describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { calculateProfitability, calculateWholeMixIllustration, nextExactMixUnits, roundMixUnits } from '../domain/profitability'
import type { ProfitabilityInputs } from '../domain/profitability'

const r = (amount: number) => Math.round(amount * 100)

function demoInputs(): ProfitabilityInputs {
  const data = createDemoBusinessData()
  const plan = data.profitabilityPlans[0]
  const quantities = new Map(plan.exactWholeProductMix.map((item) => [item.productId, item.quantity]))
  const totalUnits = plan.exactWholeProductMix.reduce((sum, item) => sum + item.quantity, 0)
  return {
    products: data.products.map((product) => ({
      id: product.id,
      name: product.name,
      sellingPriceMinor: product.sellingPriceMinor,
      discountMinor: 0,
      purchaseCostMinor: product.purchaseCostMinor,
      packagingCostMinor: product.packagingCostMinor,
      deliveryCostMinor: product.deliveryCostMinor,
      paymentFeeMinor: 0,
      otherVariableCostMinor: product.otherVariableCostMinor,
      mixPercent: (quantities.get(product.id) ?? 0) / totalUnits * 100,
      included: true,
    })),
    monthlyFixedCostMinor: data.profitabilityPlans[0].monthlyFixedCostMinor,
    targetProfitMinor: plan.targetOperatingProfitMinor,
    plannedMonthlyUnits: totalUnits,
  }
}

describe('Phase 6 Profitability Lab', () => {
  it('calculates the exact Ahsan per-product contribution and weighted mix', () => {
    const result = calculateProfitability(demoInputs())

    expect(result.products.map((product) => [product.name, product.variableCostMinor, product.contributionMinor, product.contributionMarginPercent])).toEqual([
      ['Black Shirt', r(1500), r(1000), 40],
      ['Blue Trousers', r(2000), r(1500), 1500 / 3500 * 100],
      ['Black Jacket', r(3500), r(2500), 2500 / 6000 * 100],
    ])
    expect(result.weightedSellingPriceMinor).toBe(r(3500))
    expect(result.weightedVariableCostMinor).toBe(r(2050))
    expect(result.weightedContributionMinor).toBe(r(1450))
    expect(result.contributionMarginPercent).toBeCloseTo(41.428571, 5)
  })

  it('calculates break-even, target-profit units, margin of safety and plan profit', () => {
    const result = calculateProfitability(demoInputs())

    expect(result.breakEvenEquivalentUnits).toBeCloseTo(130000 / 1450, 8)
    expect(result.breakEvenWholeUnits).toBe(90)
    expect(result.breakEvenRevenueMinor).toBe(r(313793.10))
    expect(result.targetProfitEquivalentUnits).toBeCloseTo(230000 / 1450, 8)
    expect(result.targetProfitWholeUnits).toBe(159)
    expect(result.plannedMonthlyUnits).toBe(160)
    expect(result.marginOfSafetyUnits).toBeCloseTo(160 - 130000 / 1450, 8)
    expect(result.marginOfSafetyPercent).toBeCloseTo((160 - 130000 / 1450) / 160 * 100, 8)
    expect(result.estimatedOperatingProfitMinor).toBe(r(102000))
  })

  it('calculates the exact 90-unit break-even and 160-unit target mix outcomes', () => {
    const result = calculateProfitability(demoInputs())
    const breakEven = calculateWholeMixIllustration(result, nextExactMixUnits(result.breakEvenWholeUnits!, result.products))
    const target = calculateWholeMixIllustration(result, nextExactMixUnits(result.targetProfitWholeUnits!, result.products))

    expect(breakEven.allocations.map((item) => [item.name, item.quantity])).toEqual([['Black Shirt', 45], ['Blue Trousers', 27], ['Black Jacket', 18]])
    expect(breakEven.units).toBe(90)
    expect(breakEven.revenueMinor).toBe(r(315000))
    expect(breakEven.contributionMinor).toBe(r(130500))
    expect(breakEven.operatingProfitMinor).toBe(r(500))
    expect(target.allocations.map((item) => [item.name, item.quantity])).toEqual([['Black Shirt', 80], ['Blue Trousers', 48], ['Black Jacket', 32]])
    expect(target.units).toBe(160)
    expect(target.revenueMinor).toBe(r(560000))
    expect(target.contributionMinor).toBe(r(232000))
    expect(target.operatingProfitMinor).toBe(r(102000))
  })

  it('normalizes a changed sales mix and responds to price and variable-cost changes', () => {
    const inputs = demoInputs()
    const baseline = calculateProfitability(inputs)
    const changed = calculateProfitability({
      ...inputs,
      products: inputs.products.map((product) => product.id === 'product-sh-blk'
        ? { ...product, sellingPriceMinor: r(2700), deliveryCostMinor: r(250), mixPercent: 70 }
        : { ...product, mixPercent: 30 }),
    })

    expect(baseline.weightedContributionMinor).toBe(r(1450))
    expect(changed.mixTotalPercent).toBe(130)
    expect(changed.products.find((product) => product.id === 'product-sh-blk')?.normalizedMixPercent).toBeCloseTo(70 / 130 * 100)
    expect(changed.weightedContributionMinor).not.toBe(baseline.weightedContributionMinor)
    expect(changed.breakEvenWholeUnits).not.toBe(baseline.breakEvenWholeUnits)
  })

  it('updates contribution and weighted results when only one product price changes', () => {
    const inputs = demoInputs()
    const baseline = calculateProfitability(inputs)
    const changed = calculateProfitability({
      ...inputs,
      products: inputs.products.map((product) => product.id === 'product-sh-blk' ? { ...product, sellingPriceMinor: r(2700) } : product),
    })

    expect(changed.products.find((product) => product.id === 'product-sh-blk')?.contributionMinor).toBe(r(1200))
    expect(changed.weightedSellingPriceMinor).toBe(r(3600))
    expect(changed.weightedContributionMinor).toBe(r(1550))
    expect(changed.breakEvenWholeUnits).toBe(84)
    expect(changed.weightedContributionMinor).not.toBe(baseline.weightedContributionMinor)
  })

  it('applies explicit discount and payment-fee assumptions once', () => {
    const inputs = demoInputs()
    const changed = calculateProfitability({
      ...inputs,
      products: inputs.products.map((product) => product.id === 'product-sh-blk'
        ? { ...product, discountMinor: r(100), paymentFeeMinor: r(50) }
        : product),
    })

    expect(changed.products.find((product) => product.id === 'product-sh-blk')).toMatchObject({
      effectiveSellingPriceMinor: r(2400),
      variableCostMinor: r(1550),
      contributionMinor: r(850),
    })
    expect(changed.weightedSellingPriceMinor).toBe(r(3450))
    expect(changed.weightedContributionMinor).toBe(r(1375))
  })

  it('supports excluding a product and changing fixed expense and target-profit assumptions', () => {
    const inputs = demoInputs()
    const baseline = calculateProfitability(inputs)
    const changed = calculateProfitability({
      ...inputs,
      products: inputs.products.map((product) => product.id === 'product-jk-blk' ? { ...product, included: false } : product),
      monthlyFixedCostMinor: r(150000),
      targetProfitMinor: r(50000),
    })

    expect(changed.products).toHaveLength(2)
    expect(changed.monthlyFixedCostMinor).toBe(r(150000))
    expect(changed.targetProfitMinor).toBe(r(50000))
    expect(changed.breakEvenWholeUnits).toBeGreaterThan(baseline.breakEvenWholeUnits!)
  })

  it('reports safe unavailable results for invalid mix and non-positive contribution', () => {
    const inputs = demoInputs()
    const noMix = calculateProfitability({ ...inputs, products: inputs.products.map((product) => ({ ...product, mixPercent: 0 })) })
    const loss = calculateProfitability({ ...inputs, products: inputs.products.map((product) => ({ ...product, sellingPriceMinor: 100 })) })

    expect(noMix.breakEvenWholeUnits).toBeNull()
    expect(noMix.issues).toContain('Enter a sales mix greater than zero for selected products.')
    expect(loss.breakEvenRevenueMinor).toBeNull()
    expect(loss.issues).toContain('Weighted contribution must be positive to calculate break-even or target-profit units.')
  })

  it('rejects negative variable cost inputs', () => {
    const inputs = demoInputs()
    const result = calculateProfitability({ ...inputs, products: inputs.products.map((product) => ({ ...product, deliveryCostMinor: -100 })) })

    expect(result.breakEvenWholeUnits).toBeNull()
    expect(result.issues).toContain('Discounts and variable costs cannot be negative.')
  })

  it('rounds illustrative mix units to the planned total', () => {
    const mix = roundMixUnits(90, [
      { id: 'shirt', mixPercent: 50 },
      { id: 'trousers', mixPercent: 30 },
      { id: 'jacket', mixPercent: 20 },
    ])

    expect(mix).toEqual([{ id: 'shirt', quantity: 45 }, { id: 'trousers', quantity: 27 }, { id: 'jacket', quantity: 18 }])
    expect(mix.reduce((sum, item) => sum + item.quantity, 0)).toBe(90)
  })
})
