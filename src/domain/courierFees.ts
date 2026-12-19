import type { CourierRateCard, CourierSettlementLine, Order, SharedBusinessData } from '../types/data'

/**
 * Courier fee & return variance calculations.
 *
 * Expected courier fees are derived from configurable rate cards (by courier
 * partner and effective date), never from hardcoded prices. If no applicable
 * rate card exists, the expected fee is reported as "unavailable" rather than
 * zero — a missing rate card is never treated as a zero charge.
 */

export interface CourierFeeInputs {
  order: Order
  courierName: string
  /** Optional measured weight (kg) and zone for weight/zone-based rate cards. */
  weightKg?: number
  zone?: string
}

export interface ExpectedFeeBreakdown {
  baseMinor: number
  weightMinor: number
  zoneMinor: number
  codFlatMinor: number
  codPercentMinor: number
  returnFeeMinor: number
  fuelSurchargeMinor: number
  remoteAreaSurchargeMinor: number
  additionalServiceFeeMinor: number
  taxMinor: number
  totalMinor: number
}

export interface CourierFeeExpectation {
  available: boolean
  reason?: string
  rateCardId?: string
  breakdown?: ExpectedFeeBreakdown
  expectedFeeMinor?: number
}

export interface CourierFeeVariance {
  orderId: string
  courierName: string
  orderDate: string
  expectedFeeMinor: number | null
  actualFeeMinor: number | null
  differenceMinor: number | null
  differencePercent: number | null
  returnFeeExpectedMinor: number | null
  returnFeeActualMinor: number | null
  returnVarianceMinor: number | null
  explanation: string
}

function roundMinor(value: number): number {
  return Math.round(value)
}

function applicableRateCard(rateCards: CourierRateCard[], courierName: string, orderDate: string): CourierRateCard | undefined {
  const normalizedCourier = courierName.trim().toLowerCase()
  const eligible = rateCards
    .filter((card) => card.courierName.trim().toLowerCase() === normalizedCourier && card.effectiveDate <= orderDate)
    .sort((left, right) => right.effectiveDate.localeCompare(left.effectiveDate))
  return eligible[0]
}

export function calculateExpectedCourierFee(inputs: CourierFeeInputs, rateCards: CourierRateCard[]): CourierFeeExpectation {
  const { order, courierName } = inputs
  const date = order.dispatchDate ?? order.orderDate
  const card = applicableRateCard(rateCards, courierName, date)
  if (!card) {
    return { available: false, reason: `No applicable rate card for ${courierName} effective on or before ${date}.` }
  }
  if (card.currency !== order.currency) {
    return { available: false, reason: `Rate card currency ${card.currency} does not match order currency ${order.currency}; conversion is not automatic.` }
  }
  if (card.weightChargePerKgMinor !== undefined && inputs.weightKg === undefined) {
    return { available: false, reason: `Measured parcel weight is required to apply rate card ${card.id}.` }
  }
  if (card.zoneRatesMinor && Object.keys(card.zoneRatesMinor).length > 0 && !inputs.zone) {
    return { available: false, reason: `Delivery zone is required to apply rate card ${card.id}.` }
  }

  const baseMinor = card.flatShippingMinor
  const weightMinor = card.weightChargePerKgMinor && inputs.weightKg !== undefined
    ? roundMinor(Math.max(0, inputs.weightKg - (card.weightBaseKg ?? 0)) * card.weightChargePerKgMinor)
    : 0
  const zoneMinor = inputs.zone && card.zoneRatesMinor?.[inputs.zone] !== undefined ? card.zoneRatesMinor[inputs.zone] : 0
  const isCod = order.paymentMethod === 'cod' || order.channel === 'cod'
  const codBasisPoints = isCod ? card.codPercentBasisPoints ?? 0 : 0
  const codPercentMinor = roundMinor((order.grossTotalMinor * codBasisPoints) / 10_000)
  const codFlatMinor = isCod ? card.codFlatFeeMinor ?? 0 : 0
  const returnFeeMinor = order.returnStatus === 'returned' ? (card.returnFlatFeeMinor ?? 0) : 0
  const fuelSurchargeMinor = card.fuelSurchargeMinor ?? 0
  const remoteAreaSurchargeMinor = card.remoteAreaSurchargeMinor ?? 0
  const additionalServiceFeeMinor = card.additionalServiceFeeMinor ?? 0
  const subtotal = baseMinor + weightMinor + zoneMinor + codFlatMinor + codPercentMinor + returnFeeMinor + fuelSurchargeMinor + remoteAreaSurchargeMinor + additionalServiceFeeMinor
  const taxMinor = roundMinor((subtotal * (card.taxPercentBasisPoints ?? 0)) / 10_000)
  const totalMinor = subtotal + taxMinor

  return {
    available: true,
    rateCardId: card.id,
    breakdown: {
      baseMinor, weightMinor, zoneMinor, codFlatMinor, codPercentMinor, returnFeeMinor,
      fuelSurchargeMinor, remoteAreaSurchargeMinor, additionalServiceFeeMinor, taxMinor, totalMinor,
    },
    expectedFeeMinor: totalMinor,
  }
}

/** Actual courier fee recorded on the settlement line (explicit field only). */
export function actualCourierFee(line: CourierSettlementLine): number | null {
  if (typeof line.actualCourierFeeMinor === 'number') return line.actualCourierFeeMinor
  // Fallback: if the report gives expected net and reported net, the gap is a deduction,
  // but that is not necessarily a fee — do not silently treat it as an actual fee.
  return null
}

export function calculateCourierFeeVariances(data: SharedBusinessData): CourierFeeVariance[] {
  const results: CourierFeeVariance[] = []
  const lineByOrder = new Map<string, CourierSettlementLine>()
  for (const line of data.courierSettlementLines) {
    if (line.orderId && !lineByOrder.has(line.orderId)) lineByOrder.set(line.orderId, line)
  }

  for (const order of data.orders) {
    const line = lineByOrder.get(order.id)
    const courierName = line?.courierName ?? order.courierPartner ?? 'Unknown courier'
    const expectation = calculateExpectedCourierFee({ order, courierName }, data.courierRateCards)
    const actual = line ? actualCourierFee(line) : null
    const expected = expectation.available ? expectation.expectedFeeMinor! : null
    const difference = expected !== null && actual !== null ? actual - expected : null
    const differencePercent = difference !== null && expected && expected > 0 ? (difference / expected) * 100 : null
    const expectedReturn = expectation.available && order.returnStatus === 'returned' ? expectation.breakdown!.returnFeeMinor : null
    const actualReturn = line && typeof line.actualReturnFeeMinor === 'number' ? line.actualReturnFeeMinor : null
    const returnVariance = expectedReturn !== null && actualReturn !== null ? actualReturn - expectedReturn : null

    let explanation: string
    if (!expectation.available) {
      explanation = `Expected courier fee cannot be calculated yet: ${expectation.reason}`
    } else if (actual === null) {
      explanation = `Expected fee is PKR ${(expected! / 100).toFixed(2)} from rate card ${expectation.rateCardId}. Actual fee has not been recorded, so variance is unavailable.`
    } else if (difference === 0) {
      explanation = `Actual courier fee matches the expected PKR ${(expected! / 100).toFixed(2)}.`
    } else {
      explanation = `${difference! > 0 ? 'Overcharge' : 'Undercharge'} of PKR ${(Math.abs(difference!) / 100).toFixed(2)} (${differencePercent?.toFixed(1)}%): expected PKR ${(expected! / 100).toFixed(2)}, actual PKR ${(actual / 100).toFixed(2)}.`
    }

    results.push({
      orderId: order.id,
      courierName,
      orderDate: order.dispatchDate ?? order.orderDate,
      expectedFeeMinor: expected,
      actualFeeMinor: actual,
      differenceMinor: difference,
      differencePercent,
      returnFeeExpectedMinor: expectedReturn,
      returnFeeActualMinor: actualReturn,
      returnVarianceMinor: returnVariance,
      explanation,
    })
  }
  return results
}

export interface CourierVarianceSummary {
  totalExpectedFeeMinor: number | null
  totalActualFeeMinor: number | null
  totalVarianceMinor: number | null
  ordersWithMissingRateCard: number
  ordersWithUnavailableActualFee: number
}

export function summariseCourierFeeVariances(variances: CourierFeeVariance[]): CourierVarianceSummary {
  const expectedComplete = variances.every((item) => item.expectedFeeMinor !== null)
  const actualComplete = variances.every((item) => item.actualFeeMinor !== null)
  const varianceComplete = variances.every((item) => item.differenceMinor !== null)
  return {
    totalExpectedFeeMinor: expectedComplete ? variances.reduce((sum, item) => sum + item.expectedFeeMinor!, 0) : null,
    totalActualFeeMinor: actualComplete ? variances.reduce((sum, item) => sum + item.actualFeeMinor!, 0) : null,
    totalVarianceMinor: varianceComplete ? variances.reduce((sum, item) => sum + item.differenceMinor!, 0) : null,
    ordersWithMissingRateCard: variances.filter((item) => item.expectedFeeMinor === null).length,
    ordersWithUnavailableActualFee: variances.filter((item) => item.expectedFeeMinor !== null && item.actualFeeMinor === null).length,
  }
}

/** Groups variances by courier partner for the comparison report. */
export function groupVariancesByCourier(variances: CourierFeeVariance[]): Array<{ courierName: string; orderCount: number; expectedMinor: number | null; actualMinor: number | null; varianceMinor: number | null }> {
  const map = new Map<string, { expected: Array<number | null>; actual: Array<number | null>; variance: Array<number | null> }>()
  for (const item of variances) {
    const entry = map.get(item.courierName) ?? { expected: [], actual: [], variance: [] }
    entry.expected.push(item.expectedFeeMinor)
    entry.actual.push(item.actualFeeMinor)
    entry.variance.push(item.differenceMinor)
    map.set(item.courierName, entry)
  }
  const completeSum = (values: Array<number | null>) => values.every((value) => value !== null) ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null
  return Array.from(map.entries()).map(([courierName, value]) => ({ courierName, orderCount: value.expected.length, expectedMinor: completeSum(value.expected), actualMinor: completeSum(value.actual), varianceMinor: completeSum(value.variance) }))
}
