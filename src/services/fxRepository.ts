import { calculateFxPayout, isSupportedFxCurrency } from '../domain/fxtrace'
import type { FXPayout, ExportInvoice, PRCRecord, SharedBusinessData } from '../types/data'
import { getAllBusinessData, replaceAllBusinessData } from './database'

export interface FxRecordDraft {
  id?: string
  invoiceNumber: string
  invoiceDate: string
  clientName: string
  invoiceCurrency: string
  invoiceAmountMinor: number
  provider: string
  providerFeeMinor: number
  payoutDate: string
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
  const data = await getAllBusinessData()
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

  const calculationResult = calculateFxPayout({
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
    invoiceCurrency: draft.invoiceCurrency,
    invoiceAmountMinor: draft.invoiceAmountMinor,
    invoiceDate: draft.invoiceDate,
    ...(cleanOptional(draft.clientName) ? { clientName: cleanOptional(draft.clientName) } : {}),
    provider,
    providerFeeMinor: draft.providerFeeMinor,
    providerFeeCurrency: draft.invoiceCurrency,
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
  await replaceAllBusinessData(data)
  return data
}

export async function deleteFxRecord(invoiceId: string): Promise<SharedBusinessData> {
  const data = await getAllBusinessData()
  if (!data.exportInvoices.some((invoice) => invoice.id === invoiceId)) {
    throw new Error('The FX invoice to remove could not be found.')
  }
  const prcRecords = data.prcRecords.filter((record) => record.exportInvoiceId === invoiceId)
  const evidenceDocumentIds = new Set(prcRecords.flatMap((record) => record.evidenceDocumentId ? [record.evidenceDocumentId] : []))
  data.exportInvoices = data.exportInvoices.filter((invoice) => invoice.id !== invoiceId)
  data.fxPayouts = data.fxPayouts.filter((payout) => payout.exportInvoiceId !== invoiceId)
  data.prcRecords = data.prcRecords.filter((record) => record.exportInvoiceId !== invoiceId)
  const remainingEvidenceIds = new Set(data.prcRecords.flatMap((record) => record.evidenceDocumentId ? [record.evidenceDocumentId] : []))
  data.evidenceDocuments = data.evidenceDocuments.filter((document) =>
    !evidenceDocumentIds.has(document.id) || remainingEvidenceIds.has(document.id))
  await replaceAllBusinessData(data)
  return data
}
