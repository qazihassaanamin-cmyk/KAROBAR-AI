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
