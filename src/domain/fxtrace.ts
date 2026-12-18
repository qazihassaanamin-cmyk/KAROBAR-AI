import type { ForeignCurrencyCode } from '../types/data'

export const FX_CURRENCIES: ForeignCurrencyCode[] = ['USD', 'EUR', 'GBP', 'AED']

export interface FxCalculationInput {
  invoiceCurrency: string
  invoiceAmountMinor: number
  providerFeeMinor: number
  bankCreditMinor?: number | null
  benchmarkRateMinorPerUnit?: number | null
}

export interface FxCalculation {
  netPayoutMinor: number
  realizedRateMinorPerUnit: number | null
  benchmarkValueMinor: number | null
  differenceAgainstBenchmarkMinor: number | null
}

export type FxCalculationResult =
  | { valid: true; calculation: FxCalculation }
  | { valid: false; error: string }

export function isSupportedFxCurrency(currency: string): currency is ForeignCurrencyCode {
  return FX_CURRENCIES.some((supportedCurrency) => supportedCurrency === currency)
}

export function calculateFxPayout(input: FxCalculationInput): FxCalculationResult {
  if (!isSupportedFxCurrency(input.invoiceCurrency)) {
    return { valid: false, error: 'Choose a supported foreign invoice currency: USD, EUR, GBP or AED.' }
  }
  if (!Number.isSafeInteger(input.invoiceAmountMinor) || input.invoiceAmountMinor <= 0) {
    return { valid: false, error: 'Invoice amount must be a positive amount with no more than two decimal places.' }
  }
  if (!Number.isSafeInteger(input.providerFeeMinor) || input.providerFeeMinor < 0) {
    return { valid: false, error: 'Provider fee must be zero or a positive amount with no more than two decimal places.' }
  }

  const netPayoutMinor = input.invoiceAmountMinor - input.providerFeeMinor
  if (netPayoutMinor <= 0) {
    return { valid: false, error: 'Provider fee must be less than the gross invoice amount.' }
  }

  const bankCreditMinor = input.bankCreditMinor
  const hasBankCredit = typeof bankCreditMinor === 'number'
  if (hasBankCredit && (!Number.isSafeInteger(bankCreditMinor) || bankCreditMinor < 0)) {
    return { valid: false, error: 'Pakistani bank credit must be zero or a positive PKR amount.' }
  }

  const benchmarkRateMinorPerUnit = input.benchmarkRateMinorPerUnit
  const hasBenchmark = typeof benchmarkRateMinorPerUnit === 'number'
  if (hasBenchmark && (!Number.isSafeInteger(benchmarkRateMinorPerUnit) || benchmarkRateMinorPerUnit <= 0)) {
    return { valid: false, error: 'Benchmark rate must be a positive PKR-per-foreign-currency-unit rate.' }
  }

  const realizedRateMinorPerUnit = hasBankCredit
    ? Math.round(bankCreditMinor * 100 / netPayoutMinor)
    : null
  const benchmarkProduct = hasBenchmark ? netPayoutMinor * benchmarkRateMinorPerUnit : null
  if ((realizedRateMinorPerUnit !== null && !Number.isSafeInteger(realizedRateMinorPerUnit)) ||
      (benchmarkProduct !== null && !Number.isSafeInteger(benchmarkProduct))) {
    return { valid: false, error: 'These amounts are too large to calculate safely.' }
  }

  const benchmarkValueMinor = benchmarkProduct === null ? null : Math.round(benchmarkProduct / 100)
  const differenceAgainstBenchmarkMinor = benchmarkValueMinor !== null && hasBankCredit
    ? benchmarkValueMinor - bankCreditMinor
    : null

  return {
    valid: true,
    calculation: {
      netPayoutMinor,
      realizedRateMinorPerUnit,
      benchmarkValueMinor,
      differenceAgainstBenchmarkMinor,
    },
  }
}


// --- Advanced FX fee breakdown, fee-vs-spread separation, partial/pooled payouts ---

export interface FxFeeBreakdownInput {
  invoiceCurrency: string
  invoiceAmountMinor: number
  /** Provider fee (existing field) in invoice currency. */
  providerFeeMinor: number
  /** Optional explicit fee components (all in invoice currency) that also reduce the payout. */
  platformFeeMinor?: number
  transferFeeMinor?: number
  conversionFeeMinor?: number
  otherFeeMinor?: number
  /** Provider-applied exchange rate (PKR minor per 1 foreign unit), if recorded. */
  appliedExchangeRateMinorPerUnit?: number
  /** Actual PKR bank credit received, if recorded. */
  bankCreditMinor?: number | null
  /** User-entered PKR-per-foreign-unit benchmark rate and its date. */
  benchmarkRateMinorPerUnit?: number | null
  benchmarkRateDate?: string | null
}

export interface FxBreakdownCalculation {
  /** Gross foreign invoice amount (foreign minor units). */
  grossForeignMinor: number
  /** Total foreign fees (provider + platform + transfer + conversion + other), foreign minor units. */
  totalForeignFeesMinor: number
  providerFeeMinor: number
  platformFeeMinor: number
  transferFeeMinor: number
  conversionFeeMinor: number
  otherFeeMinor: number
  /** Net foreign payout = gross − total fees. */
  netForeignPayoutMinor: number
  /** Expected PKR at the provider's applied rate (if recorded). */
  pkrAtAppliedRateMinor: number | null
  appliedExchangeRateMinorPerUnit: number | null
  /** Expected PKR at the user's benchmark rate. */
  expectedPkrAtBenchmarkMinor: number | null
  benchmarkRateMinorPerUnit: number | null
  /** Actual PKR bank credit received. */
  actualBankCreditMinor: number | null
  /** Realised exchange rate = actual PKR bank credit ÷ net foreign payout. */
  realisedRateMinorPerUnit: number | null
  /** FX-rate effect vs benchmark = expected PKR at benchmark − actual PKR (positive = shortfall). */
  fxDifferenceVsBenchmarkMinor: number | null
  /** Total deduction/spread = expected PKR at benchmark − actual PKR, separating fees and FX effect. */
  totalSpreadVsBenchmarkMinor: number | null
  /**
   * FX-only effect (excluding fees): (benchmark rate − realised rate) × net foreign payout,
   * excluding the foreign-fee component. Positive = FX shortfall beyond the benchmark.
   */
  fxRateEffectMinor: number | null
}

export type FxBreakdownResult =
  | { valid: true; calculation: FxBreakdownCalculation }
  | { valid: false; error: string }

/**
 * Advanced FX calculation that keeps foreign fees separate from the exchange-rate
 * effect. Never invents a rate: applied rate and benchmark are used only when recorded.
 * Cross-currency math is explicit (foreign minor units → PKR minor units via a recorded rate).
 */
export function calculateFxBreakdown(input: FxFeeBreakdownInput): FxBreakdownResult {
  if (!isSupportedFxCurrency(input.invoiceCurrency)) {
    return { valid: false, error: 'Choose a supported foreign invoice currency: USD, EUR, GBP or AED.' }
  }
  if (!Number.isSafeInteger(input.invoiceAmountMinor) || input.invoiceAmountMinor <= 0) {
    return { valid: false, error: 'Invoice amount must be a positive amount with no more than two decimal places.' }
  }
  const providerFeeMinor = input.providerFeeMinor ?? 0
  const platformFeeMinor = input.platformFeeMinor ?? 0
  const transferFeeMinor = input.transferFeeMinor ?? 0
  const conversionFeeMinor = input.conversionFeeMinor ?? 0
  const otherFeeMinor = input.otherFeeMinor ?? 0
  for (const [label, fee] of [['Provider fee', providerFeeMinor], ['Platform fee', platformFeeMinor], ['Transfer fee', transferFeeMinor], ['Conversion fee', conversionFeeMinor], ['Other fee', otherFeeMinor]] as Array<[string, number]>) {
    if (!Number.isSafeInteger(fee) || fee < 0) return { valid: false, error: `${label} must be zero or a positive amount.` }
  }
  const totalForeignFeesMinor = providerFeeMinor + platformFeeMinor + transferFeeMinor + conversionFeeMinor + otherFeeMinor
  const netForeignPayoutMinor = input.invoiceAmountMinor - totalForeignFeesMinor
  if (netForeignPayoutMinor <= 0) return { valid: false, error: 'Total fees must be less than the gross invoice amount.' }

  const applied = input.appliedExchangeRateMinorPerUnit
  const hasApplied = typeof applied === 'number'
  if (hasApplied && (!Number.isSafeInteger(applied) || applied <= 0)) return { valid: false, error: 'Applied exchange rate must be a positive PKR-per-foreign-unit rate.' }
  const pkrAtAppliedRateMinor = hasApplied ? Math.round(netForeignPayoutMinor * applied / 100) : null

  const benchmark = input.benchmarkRateMinorPerUnit
  const hasBenchmark = typeof benchmark === 'number'
  if (hasBenchmark && (!Number.isSafeInteger(benchmark) || benchmark <= 0)) return { valid: false, error: 'Benchmark rate must be a positive PKR-per-foreign-unit rate.' }
  const expectedPkrAtBenchmarkMinor = hasBenchmark ? Math.round(netForeignPayoutMinor * benchmark / 100) : null

  const bankCredit = input.bankCreditMinor
  const hasBankCredit = typeof bankCredit === 'number'
  if (hasBankCredit && (!Number.isSafeInteger(bankCredit) || bankCredit < 0)) return { valid: false, error: 'Pakistani bank credit must be zero or a positive PKR amount.' }

  const realisedRateMinorPerUnit = hasBankCredit ? Math.round(bankCredit * 100 / netForeignPayoutMinor) : null
  const fxDifferenceVsBenchmarkMinor = expectedPkrAtBenchmarkMinor !== null && hasBankCredit ? expectedPkrAtBenchmarkMinor - bankCredit : null
  const totalSpreadVsBenchmarkMinor = fxDifferenceVsBenchmarkMinor
  // FX-only component: (benchmark − realised) × payout, when both rates exist.
  const fxRateEffectMinor = hasBenchmark && realisedRateMinorPerUnit !== null
    ? Math.round((benchmark - realisedRateMinorPerUnit) * netForeignPayoutMinor / 100)
    : null

  return {
    valid: true,
    calculation: {
      grossForeignMinor: input.invoiceAmountMinor,
      totalForeignFeesMinor, providerFeeMinor, platformFeeMinor, transferFeeMinor, conversionFeeMinor, otherFeeMinor,
      netForeignPayoutMinor,
      pkrAtAppliedRateMinor, appliedExchangeRateMinorPerUnit: hasApplied ? applied : null,
      expectedPkrAtBenchmarkMinor, benchmarkRateMinorPerUnit: hasBenchmark ? benchmark : null,
      actualBankCreditMinor: hasBankCredit ? bankCredit : null,
      realisedRateMinorPerUnit, fxDifferenceVsBenchmarkMinor, totalSpreadVsBenchmarkMinor, fxRateEffectMinor,
    },
  }
}

/** Validates a partial payout does not exceed the invoice's outstanding foreign amount. */
export function validatePartialPayout(existingPayoutMinor: number, invoiceNetPayoutMinor: number, newPayoutMinor: number): { valid: boolean; error?: string } {
  if (!Number.isSafeInteger(newPayoutMinor) || newPayoutMinor <= 0) return { valid: false, error: 'Partial payout amount must be a positive amount.' }
  if (existingPayoutMinor + newPayoutMinor > invoiceNetPayoutMinor) return { valid: false, error: 'Partial payouts cannot exceed the invoice net payout amount.' }
  return { valid: true }
}

/** Splits a pooled bank credit across invoices proportionally to their foreign amounts. */
export function allocatePooledPayout(totalBankCreditMinor: number, invoices: Array<{ exportInvoiceId: string; foreignAmountMinor: number }>): Array<{ exportInvoiceId: string; foreignAmountMinor: number; bankCreditMinor: number }> {
  const totalForeign = invoices.reduce((sum, invoice) => sum + invoice.foreignAmountMinor, 0)
  if (totalForeign <= 0) return []
  let allocated = 0
  return invoices.map((invoice, index) => {
    const share = index === invoices.length - 1 ? totalBankCreditMinor - allocated : Math.floor((totalBankCreditMinor * invoice.foreignAmountMinor) / totalForeign)
    allocated += share
    return { exportInvoiceId: invoice.exportInvoiceId, foreignAmountMinor: invoice.foreignAmountMinor, bankCreditMinor: share }
  })
}
