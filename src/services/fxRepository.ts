import { calculateFxBreakdown, calculateFxPayout, isSupportedFxCurrency, validatePartialPayout, allocatePooledPayout } from '../domain/fxtrace'
import type { FXPayout, ExportInvoice, FxPayoutAllocation, PRCRecord, SharedBusinessData } from '../types/data'
import { mutateBusinessDataAtomically } from './database'

export interface FxRecordDraft {
  id?: string
  invoiceNumber: string
  exportOrderId?: string
  invoiceDate: string
  clientName: string
  invoiceCurrency: string
  invoiceAmountMinor: number
  provider: string
  providerFeeMinor: number
  platformFeeMinor?: number
  transferFeeMinor?: number
  conversionFeeMinor?: number
  otherFeeMinor?: number
  appliedExchangeRateMinorPerUnit?: number | null
  payoutDate: string
  expectedBankCreditMinor?: number | null
  bankCreditMinor: number | null
  bankCreditDate: string
  benchmarkRateMinorPerUnit: number | null
  benchmarkRateDate: string
  benchmarkRateSource: string
  providerReference: string
  bankReference: string
  eprcReference: string
  eprcStatus: PRCRecord['status']
  eprcNote: string
  notes: string
  supportingDocumentReferences: string[]
}

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const timestamp = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
}

function optionalDate(value: string, label: string): string | undefined {
  const trimmed = value.trim()
  if (trimmed && !isValidDate(trimmed)) throw new Error(`${label} must be a valid calendar date.`)
  return trimmed || undefined
}

function cleanOptional(value: string): string | undefined {
  return value.trim() || undefined
}

export async function saveFxRecord(draft: FxRecordDraft): Promise<SharedBusinessData> {
  return mutateBusinessDataAtomically(data => {
    if (!data.businessProfiles.length) throw new Error('Load or create a business profile before saving an FX record.')

    const invoiceNumber = draft.invoiceNumber.trim()
    const provider = draft.provider.trim()
    if (!invoiceNumber) throw new Error('Enter the foreign invoice number.')
    if (!isValidDate(draft.invoiceDate)) throw new Error('Invoice date must be a valid calendar date.')
    if (!provider) throw new Error('Enter the payment provider.')
    if (!isSupportedFxCurrency(draft.invoiceCurrency)) throw new Error('Choose a supported foreign invoice currency.')
    if (draft.eprcStatus === 'documented' && !draft.eprcReference.trim()) {
      throw new Error('Enter the manually recorded ePRC reference or choose another documentation status.')
    }
    const payoutDate = optionalDate(draft.payoutDate, 'Payout date')
    const bankCreditDate = optionalDate(draft.bankCreditDate, 'Bank credit date')
    const benchmarkRateDate = optionalDate(draft.benchmarkRateDate, 'Benchmark date')
    if (draft.bankCreditMinor !== null && !bankCreditDate) {
      throw new Error('Enter the bank credit date when a bank credit amount is recorded.')
    }

    const breakdownResult = calculateFxBreakdown({
      invoiceCurrency: draft.invoiceCurrency,
      invoiceAmountMinor: draft.invoiceAmountMinor,
      providerFeeMinor: draft.providerFeeMinor,
      platformFeeMinor: draft.platformFeeMinor,
      transferFeeMinor: draft.transferFeeMinor,
      conversionFeeMinor: draft.conversionFeeMinor,
      otherFeeMinor: draft.otherFeeMinor,
      appliedExchangeRateMinorPerUnit: draft.appliedExchangeRateMinorPerUnit ?? undefined,
      bankCreditMinor: draft.bankCreditMinor,
      benchmarkRateMinorPerUnit: draft.benchmarkRateMinorPerUnit,
    })
    if (!breakdownResult.valid) throw new Error(breakdownResult.error)
    const breakdown = breakdownResult.calculation
    // Keep calculating via the original single-fee calculator for the stored payout fields
    // (provider fee only net payout when no extra fees). When extra fees are present, the
    // breakdown net payout is authoritative.
    const hasExtraFees = Boolean(draft.platformFeeMinor || draft.transferFeeMinor || draft.conversionFeeMinor || draft.otherFeeMinor)
    const calculationResult = hasExtraFees
      ? { valid: true as const, calculation: { netPayoutMinor: breakdown.netForeignPayoutMinor, realizedRateMinorPerUnit: breakdown.realisedRateMinorPerUnit, benchmarkValueMinor: breakdown.expectedPkrAtBenchmarkMinor, differenceAgainstBenchmarkMinor: breakdown.fxDifferenceVsBenchmarkMinor } }
      : calculateFxPayout({
        invoiceCurrency: draft.invoiceCurrency,
        invoiceAmountMinor: draft.invoiceAmountMinor,
        providerFeeMinor: draft.providerFeeMinor,
        bankCreditMinor: draft.bankCreditMinor,
        benchmarkRateMinorPerUnit: draft.benchmarkRateMinorPerUnit,
      })
    if (!calculationResult.valid) throw new Error(calculationResult.error)

    const existingInvoice = draft.id ? data.exportInvoices.find((invoice) => invoice.id === draft.id) : undefined
    if (draft.id && !existingInvoice) throw new Error('The FX invoice to edit could not be found.')
    const duplicate = data.exportInvoices.find((invoice) =>
      invoice.id !== draft.id && invoice.reference.trim().toLocaleLowerCase() === invoiceNumber.toLocaleLowerCase())
    if (duplicate) throw new Error('That foreign invoice number is already recorded.')

    const invoiceId = existingInvoice?.id ?? createId('export-invoice')
    const payout = data.fxPayouts.find((record) => record.exportInvoiceId === invoiceId)
    const calculation = calculationResult.calculation
    const invoice: ExportInvoice = {
      id: invoiceId,
      reference: invoiceNumber,
      ...(draft.exportOrderId ? { exportOrderId: draft.exportOrderId } : {}),
      invoiceCurrency: draft.invoiceCurrency,
      invoiceAmountMinor: draft.invoiceAmountMinor,
      invoiceDate: draft.invoiceDate,
      ...(cleanOptional(draft.clientName) ? { clientName: cleanOptional(draft.clientName) } : {}),
      provider,
      providerFeeMinor: draft.providerFeeMinor,
      providerFeeCurrency: draft.invoiceCurrency,
      ...(draft.platformFeeMinor ? { platformFeeMinor: draft.platformFeeMinor } : {}),
      ...(draft.transferFeeMinor ? { transferFeeMinor: draft.transferFeeMinor } : {}),
      ...(draft.conversionFeeMinor ? { conversionFeeMinor: draft.conversionFeeMinor } : {}),
      ...(draft.otherFeeMinor ? { otherFeeMinor: draft.otherFeeMinor } : {}),
      ...(typeof draft.appliedExchangeRateMinorPerUnit === 'number' ? { appliedExchangeRateMinorPerUnit: draft.appliedExchangeRateMinorPerUnit } : {}),
      netPayoutMinor: calculation.netPayoutMinor,
      netPayoutCurrency: draft.invoiceCurrency,
      ...(existingInvoice?.referenceNumber ? { referenceNumber: existingInvoice.referenceNumber } : {}),
      ...(payoutDate ? { payoutDate } : {}),
      ...(cleanOptional(draft.notes) ? { notes: cleanOptional(draft.notes) } : {}),
      ...(draft.supportingDocumentReferences.filter(Boolean).length
        ? { supportingDocumentReferences: draft.supportingDocumentReferences.map((reference) => reference.trim()).filter(Boolean) }
        : {}),
      provenance: 'manual',
    }
    const updatedPayout: FXPayout = {
      id: payout?.id ?? createId('fx-payout'),
      exportInvoiceId: invoiceId,
      bankCreditCurrency: 'PKR',
      ...(typeof draft.expectedBankCreditMinor === 'number' ? { expectedBankCreditMinor: draft.expectedBankCreditMinor } : {}),
      ...(draft.bankCreditMinor !== null ? { bankCreditMinor: draft.bankCreditMinor, receivedAt: bankCreditDate } : {}),
      ...(draft.benchmarkRateMinorPerUnit !== null ? { benchmarkRateMinorPerUnit: draft.benchmarkRateMinorPerUnit } : {}),
      ...(benchmarkRateDate ? { benchmarkRateDate } : {}),
      ...(cleanOptional(draft.benchmarkRateSource) ? { benchmarkRateSource: cleanOptional(draft.benchmarkRateSource) } : {}),
      ...(calculation.realizedRateMinorPerUnit !== null ? { realizedRateMinorPerUnit: calculation.realizedRateMinorPerUnit } : {}),
      ...(calculation.benchmarkValueMinor !== null ? { benchmarkValueMinor: calculation.benchmarkValueMinor } : {}),
      ...(calculation.differenceAgainstBenchmarkMinor !== null ? { differenceAgainstBenchmarkMinor: calculation.differenceAgainstBenchmarkMinor } : {}),
      ...(cleanOptional(draft.providerReference) ? { providerReference: cleanOptional(draft.providerReference) } : {}),
      ...(cleanOptional(draft.bankReference) ? { bankReference: cleanOptional(draft.bankReference) } : {}),
      provenance: 'manual',
    }
    const existingPrc = data.prcRecords.find((record) => record.exportInvoiceId === invoiceId)
    const prcRecord: PRCRecord = {
      id: existingPrc?.id ?? createId('prc-record'),
      type: 'ePRC',
      reference: draft.eprcReference.trim(),
      status: draft.eprcStatus,
      exportInvoiceId: invoiceId,
      ...(existingPrc?.evidenceDocumentId ? { evidenceDocumentId: existingPrc.evidenceDocumentId } : {}),
      note: draft.eprcNote.trim() || 'Manually tracked documentation status only; KAROBAR IQ does not issue official ePRCs.',
    }

    data.exportInvoices = existingInvoice
      ? data.exportInvoices.map((record) => record.id === invoiceId ? invoice : record)
      : [...data.exportInvoices, invoice]
    data.fxPayouts = payout
      ? data.fxPayouts.map((record) => record.id === payout.id ? updatedPayout : record)
      : [...data.fxPayouts, updatedPayout]
    data.prcRecords = existingPrc
      ? data.prcRecords.map((record) => record.id === existingPrc.id ? prcRecord : record)
      : [...data.prcRecords, prcRecord]
    return data
  })
}

export async function deleteFxRecord(invoiceId: string): Promise<SharedBusinessData> {
  return mutateBusinessDataAtomically(data => {
    if (!data.exportInvoices.some((invoice) => invoice.id === invoiceId)) {
      throw new Error('The FX invoice to remove could not be found.')
    }
    const prcRecords = data.prcRecords.filter((record) => record.exportInvoiceId === invoiceId)
    const evidenceDocumentIds = new Set(prcRecords.flatMap((record) => record.evidenceDocumentId ? [record.evidenceDocumentId] : []))
    data.exportInvoices = data.exportInvoices.filter((invoice) => invoice.id !== invoiceId)
    data.fxPayouts = data.fxPayouts.filter((payout) => payout.exportInvoiceId !== invoiceId)
    data.fxPayoutAllocations = data.fxPayoutAllocations.filter((allocation) => allocation.exportInvoiceId !== invoiceId)
    data.prcRecords = data.prcRecords.filter((record) => record.exportInvoiceId !== invoiceId)
    const remainingEvidenceIds = new Set(data.prcRecords.flatMap((record) => record.evidenceDocumentId ? [record.evidenceDocumentId] : []))
    data.evidenceDocuments = data.evidenceDocuments.filter((document) =>
      !evidenceDocumentIds.has(document.id) || remainingEvidenceIds.has(document.id))
    return data
  })
}


// --- Partial payouts (multiple payouts per invoice) --------------------------

export interface PartialPayoutInput {
  exportInvoiceId: string
  /** Foreign-currency amount this payout covers (same currency as invoice). */
  payoutAmountMinor: number
  bankCreditMinor?: number
  receivedAt?: string
  benchmarkRateMinorPerUnit?: number
  benchmarkRateDate?: string
  benchmarkRateSource?: string
  providerReference?: string
  bankReference?: string
}

/**
 * Records a partial payout for an invoice. Multiple payouts may cover one
 * invoice; the sum of partial payouts may never exceed the invoice net payout.
 */
export async function recordPartialPayout(input: PartialPayoutInput): Promise<FXPayout> {
  return mutateBusinessDataAtomically(data => {
    const invoice = data.exportInvoices.find((item) => item.id === input.exportInvoiceId)
    if (!invoice) throw new Error('The FX invoice could not be found.')
    if (!Number.isSafeInteger(input.payoutAmountMinor) || input.payoutAmountMinor <= 0) throw new Error('Partial payout amount must be a positive amount.')

    const existingPartial = data.fxPayouts
      .filter((payout) => payout.exportInvoiceId === invoice.id && typeof payout.payoutAmountMinor === 'number')
      .reduce((sum, payout) => sum + (payout.payoutAmountMinor ?? 0), 0)
    const validation = validatePartialPayout(existingPartial, invoice.netPayoutMinor, input.payoutAmountMinor)
    if (!validation.valid) throw new Error(validation.error ?? 'The partial payout is invalid.')

    const bankCreditMinor = input.bankCreditMinor
    if (typeof bankCreditMinor === 'number' && (!Number.isSafeInteger(bankCreditMinor) || bankCreditMinor < 0)) {
      throw new Error('Pakistani bank credit must be zero or a positive PKR amount.')
    }
    const realizedRate = typeof bankCreditMinor === 'number'
      ? Math.round(bankCreditMinor * 100 / input.payoutAmountMinor)
      : null

    const payout: FXPayout = {
      id: createId('fx-payout'),
      exportInvoiceId: invoice.id,
      bankCreditCurrency: 'PKR',
      payoutAmountMinor: input.payoutAmountMinor,
      ...(typeof bankCreditMinor === 'number' ? { bankCreditMinor, receivedAt: input.receivedAt } : {}),
      ...(typeof input.benchmarkRateMinorPerUnit === 'number' ? { benchmarkRateMinorPerUnit: input.benchmarkRateMinorPerUnit } : {}),
      ...(input.benchmarkRateDate ? { benchmarkRateDate: input.benchmarkRateDate } : {}),
      ...(input.benchmarkRateSource ? { benchmarkRateSource: input.benchmarkRateSource } : {}),
      ...(realizedRate !== null ? { realizedRateMinorPerUnit: realizedRate } : {}),
      ...(input.providerReference ? { providerReference: input.providerReference } : {}),
      ...(input.bankReference ? { bankReference: input.bankReference } : {}),
      provenance: 'manual',
    }
    data.fxPayouts.push(payout)
    return payout
  })
}

// --- Pooled payouts (one payout allocated to multiple invoices) --------------

export interface PooledPayoutInput {
  /** Total PKR bank credit received for this pooled payout. */
  totalBankCreditMinor: number
  receivedAt?: string
  bankReference?: string
  providerReference?: string
  benchmarkRateMinorPerUnit?: number
  benchmarkRateDate?: string
  benchmarkRateSource?: string
  /** Invoices and how much of each invoice's net payout the pooled payout covers. */
  invoices: Array<{ exportInvoiceId: string; foreignAmountMinor: number }>
}

/**
 * Records one PKR payout that covers several invoices, allocating the bank
 * credit proportionally to each invoice's foreign amount. Allocations are
 * stored in `fxPayoutAllocations`; explicit currencies are enforced.
 */
export async function recordPooledPayout(input: PooledPayoutInput): Promise<{ payout: FXPayout; allocations: FxPayoutAllocation[] }> {
  return mutateBusinessDataAtomically(data => {
    if (!Number.isSafeInteger(input.totalBankCreditMinor) || input.totalBankCreditMinor <= 0) throw new Error('Total bank credit must be a positive PKR amount.')
    if (!input.invoices.length) throw new Error('Select at least one invoice for a pooled payout.')
    for (const entry of input.invoices) {
      const invoice = data.exportInvoices.find((item) => item.id === entry.exportInvoiceId)
      if (!invoice) throw new Error('An invoice in the pooled payout could not be found.')
      if (!Number.isSafeInteger(entry.foreignAmountMinor) || entry.foreignAmountMinor <= 0) throw new Error('Each invoice amount must be positive.')
      if (entry.foreignAmountMinor > invoice.netPayoutMinor) throw new Error('A pooled payout cannot cover more than an invoice net payout.')
    }
    const payoutId = createId('fx-payout')
    const shares = allocatePooledPayout(input.totalBankCreditMinor, input.invoices)
    const allocations: FxPayoutAllocation[] = shares.map((share) => {
      const invoice = data.exportInvoices.find((item) => item.id === share.exportInvoiceId)!
      return {
        id: createId('fx-allocation'),
        payoutId,
        exportInvoiceId: share.exportInvoiceId,
        foreignAmountMinor: share.foreignAmountMinor,
        bankCreditMinor: share.bankCreditMinor,
        currency: invoice.invoiceCurrency,
        createdAt: new Date().toISOString(),
      }
    })
    const payout: FXPayout = {
      id: payoutId,
      exportInvoiceId: input.invoices[0].exportInvoiceId,
      bankCreditCurrency: 'PKR',
      bankCreditMinor: input.totalBankCreditMinor,
      isPooledPayout: true,
      ...(input.receivedAt ? { receivedAt: input.receivedAt } : {}),
      ...(input.bankReference ? { bankReference: input.bankReference } : {}),
      ...(input.providerReference ? { providerReference: input.providerReference } : {}),
      ...(typeof input.benchmarkRateMinorPerUnit === 'number' ? { benchmarkRateMinorPerUnit: input.benchmarkRateMinorPerUnit } : {}),
      ...(input.benchmarkRateDate ? { benchmarkRateDate: input.benchmarkRateDate } : {}),
      ...(input.benchmarkRateSource ? { benchmarkRateSource: input.benchmarkRateSource } : {}),
      provenance: 'manual',
    }
    data.fxPayouts.push(payout)
    data.fxPayoutAllocations.push(...allocations)
    return { payout, allocations }
  })
}

