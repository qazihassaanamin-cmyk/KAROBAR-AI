import { orderChannel } from '../domain/orderChannels'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowDownToLine, ArrowUpRight, CircleHelp, FileText, Plus, Save, Trash2, X } from 'lucide-react'
import { calculateFxPayout, calculateFxBreakdown, FX_CURRENCIES } from '../domain/fxtrace'
import { deleteFxRecord, saveFxRecord } from '../services/fxRepository'
import type { FxRecordDraft } from '../services/fxRepository'
import { getAllBusinessData } from '../services/database'
import { deleteImportFxPayment, saveImportFxPayment } from '../services/importFxRepository'
import type { ImportFxPaymentDraft } from '../services/importFxRepository'
import type { ExportInvoice, FXPayout, PRCRecord, SharedBusinessData } from '../types/data'

interface FxForm {
  id?: string
  invoiceNumber: string
  exportOrderId: string
  invoiceDate: string
  clientName: string
  invoiceCurrency: string
  invoiceAmount: string
  provider: string
  providerFee: string
  platformFee: string
  transferFee: string
  conversionFee: string
  otherFee: string
  appliedExchangeRate: string
  payoutDate: string
  bankCredit: string
  bankCreditDate: string
  benchmarkRate: string
  benchmarkRateDate: string
  benchmarkRateSource: string
  providerReference: string
  bankReference: string
  expectedBankCredit: string
  eprcReference: string
  eprcStatus: PRCRecord['status']
  eprcNote: string
  notes: string
  supportingDocumentReferences: string
}

const emptyForm = (): FxForm => ({
  invoiceNumber: '',
  exportOrderId: '',
  invoiceDate: '',
  clientName: '',
  invoiceCurrency: 'USD',
  invoiceAmount: '',
  provider: '',
  providerFee: '',
  platformFee: '',
  transferFee: '',
  conversionFee: '',
  otherFee: '',
  appliedExchangeRate: '',
  payoutDate: '',
  bankCredit: '',
  bankCreditDate: '',
  benchmarkRate: '',
  benchmarkRateDate: '',
  benchmarkRateSource: '',
  providerReference: '',
  bankReference: '',
  expectedBankCredit: '',
  eprcReference: '',
  eprcStatus: 'missing',
  eprcNote: '',
  notes: '',
  supportingDocumentReferences: '',
})

const parseMinor = (value: string) => {
  const parsed = Number(value)
  return value.trim() && Number.isFinite(parsed) ? Math.round(parsed * 100) : Number.NaN
}

const parseOptionalMinor = (value: string) => value.trim() ? parseMinor(value) : null
const formatInputAmount = (minor: number | undefined) => minor === undefined ? '' : (minor / 100).toFixed(2)
const formatMoney = (currency: string, minor: number | null | undefined) => minor === null || minor === undefined
  ? 'Unavailable'
  : new Intl.NumberFormat('en-PK', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100)
const formatRate = (minor: number | null | undefined) => minor === null || minor === undefined ? 'Unavailable' : (minor / 100).toFixed(2)

const prcLabels: Record<PRCRecord['status'], string> = {
  demonstration_placeholder: 'Fictional demo placeholder',
  not_official: 'Manual reference · not official',
  documented: 'Reference recorded by user',
  missing: 'Missing',
}

function formFromRecord(invoice: ExportInvoice, payout: FXPayout | undefined, prc: PRCRecord | undefined): FxForm {
  return {
    id: invoice.id,
    invoiceNumber: invoice.reference,
    exportOrderId: invoice.exportOrderId ?? '',
    invoiceDate: invoice.invoiceDate,
    clientName: invoice.clientName ?? '',
    invoiceCurrency: invoice.invoiceCurrency,
    invoiceAmount: formatInputAmount(invoice.invoiceAmountMinor),
    provider: invoice.provider,
    providerFee: formatInputAmount(invoice.providerFeeMinor),
    platformFee: formatInputAmount(invoice.platformFeeMinor),
    transferFee: formatInputAmount(invoice.transferFeeMinor),
    conversionFee: formatInputAmount(invoice.conversionFeeMinor),
    otherFee: formatInputAmount(invoice.otherFeeMinor),
    appliedExchangeRate: invoice.appliedExchangeRateMinorPerUnit === undefined ? '' : formatRate(invoice.appliedExchangeRateMinorPerUnit),
    payoutDate: invoice.payoutDate ?? invoice.paymentDate ?? '',
    expectedBankCredit: formatInputAmount(payout?.expectedBankCreditMinor),
    bankCredit: formatInputAmount(payout?.bankCreditMinor),
    bankCreditDate: payout?.receivedAt ?? '',
    benchmarkRate: payout?.benchmarkRateMinorPerUnit === undefined ? '' : formatRate(payout.benchmarkRateMinorPerUnit),
    benchmarkRateDate: payout?.benchmarkRateDate ?? '',
    benchmarkRateSource: payout?.benchmarkRateSource ?? '',
    providerReference: payout?.providerReference ?? invoice.referenceNumber ?? '',
    bankReference: payout?.bankReference ?? '',
    eprcReference: prc?.reference ?? '',
    eprcStatus: prc?.status ?? 'missing',
    eprcNote: prc?.note ?? '',
    notes: invoice.notes ?? '',
    supportingDocumentReferences: invoice.supportingDocumentReferences?.join(', ') ?? '',
  }
}

function toDraft(form: FxForm): FxRecordDraft {
  return {
    id: form.id,
    invoiceNumber: form.invoiceNumber,
    exportOrderId: form.exportOrderId || undefined,
    invoiceDate: form.invoiceDate,
    clientName: form.clientName,
    invoiceCurrency: form.invoiceCurrency,
    invoiceAmountMinor: parseMinor(form.invoiceAmount),
    provider: form.provider,
    providerFeeMinor: parseMinor(form.providerFee),
    platformFeeMinor: parseOptionalMinor(form.platformFee) ?? undefined,
    transferFeeMinor: parseOptionalMinor(form.transferFee) ?? undefined,
    conversionFeeMinor: parseOptionalMinor(form.conversionFee) ?? undefined,
    otherFeeMinor: parseOptionalMinor(form.otherFee) ?? undefined,
    appliedExchangeRateMinorPerUnit: parseOptionalMinor(form.appliedExchangeRate),
    payoutDate: form.payoutDate,
    expectedBankCreditMinor: parseOptionalMinor(form.expectedBankCredit),
    bankCreditMinor: parseOptionalMinor(form.bankCredit),
    bankCreditDate: form.bankCreditDate,
    benchmarkRateMinorPerUnit: parseOptionalMinor(form.benchmarkRate),
    benchmarkRateDate: form.benchmarkRateDate,
    benchmarkRateSource: form.benchmarkRateSource,
    providerReference: form.providerReference,
    bankReference: form.bankReference,
    eprcReference: form.eprcReference,
    eprcStatus: form.eprcStatus,
    eprcNote: form.eprcNote,
    notes: form.notes,
    supportingDocumentReferences: form.supportingDocumentReferences.split(',').map((reference) => reference.trim()).filter(Boolean),
  }
}

function RecordSummary({ invoice, payout, prc, onEdit, onDelete }: {
  invoice: ExportInvoice
  payout?: FXPayout
  prc?: PRCRecord
  onEdit: () => void
  onDelete: () => void
}) {
  const calculation = calculateFxPayout({
    invoiceCurrency: invoice.invoiceCurrency,
    invoiceAmountMinor: invoice.invoiceAmountMinor,
    providerFeeMinor: invoice.providerFeeMinor,
    bankCreditMinor: payout?.bankCreditMinor,
    benchmarkRateMinorPerUnit: payout?.benchmarkRateMinorPerUnit,
  })
  const result = calculation.valid ? calculation.calculation : null
  const breakdown = calculateFxBreakdown({
    invoiceCurrency: invoice.invoiceCurrency,
    invoiceAmountMinor: invoice.invoiceAmountMinor,
    providerFeeMinor: invoice.providerFeeMinor,
    platformFeeMinor: invoice.platformFeeMinor,
    transferFeeMinor: invoice.transferFeeMinor,
    conversionFeeMinor: invoice.conversionFeeMinor,
    otherFeeMinor: invoice.otherFeeMinor,
    appliedExchangeRateMinorPerUnit: invoice.appliedExchangeRateMinorPerUnit,
    bankCreditMinor: payout?.bankCreditMinor,
    benchmarkRateMinorPerUnit: payout?.benchmarkRateMinorPerUnit,
  })
  const split = breakdown.valid ? breakdown.calculation : null

  return (
    <article className="fx-record-card">
      <header className="fx-record-header">
        <div>
          <span className="section-kicker">{invoice.provenance === 'demo' ? 'EXAMPLE RECORD' : 'ENTERED RECORD'}</span>
          <h3>{invoice.reference}</h3>
          <p>{invoice.invoiceDate}{invoice.clientName ? ` · ${invoice.clientName}` : ''} · {invoice.provider}</p>
        </div>
        <div className="fx-record-actions">
          <button className="secondary-button" type="button" onClick={onEdit}><FileText size={13} /> Edit</button>
          <button className="secondary-button fx-delete-button" type="button" onClick={onDelete} aria-label={`Delete ${invoice.reference}`}><Trash2 size={13} /></button>
        </div>
      </header>

      <div className="fx-journey" aria-label="Foreign payment stages">
        <article><span>Gross invoice</span><strong>{formatMoney(invoice.invoiceCurrency, invoice.invoiceAmountMinor)}</strong><small>{invoice.invoiceCurrency} · invoice date {invoice.invoiceDate}</small></article>
        <article><span>Foreign fees</span><strong>− {formatMoney(invoice.providerFeeCurrency ?? invoice.invoiceCurrency, split?.totalForeignFeesMinor ?? invoice.providerFeeMinor)}</strong><small>{invoice.provider}{split && split.totalForeignFeesMinor !== invoice.providerFeeMinor ? ` · includes platform/transfer/conversion fees` : ''}</small></article>
        <article><span>Net payout</span><strong>{formatMoney(invoice.netPayoutCurrency, result?.netPayoutMinor ?? invoice.netPayoutMinor)}</strong><small>{invoice.payoutDate ?? invoice.paymentDate ? `Payout date ${invoice.payoutDate ?? invoice.paymentDate}` : 'Payout date not recorded'}</small></article>
        <article><span>Pakistani bank credit</span><strong>{formatMoney('PKR', payout?.bankCreditMinor)}</strong><small>{payout?.receivedAt ? `Credit date ${payout.receivedAt}` : 'Awaiting bank credit details'}</small></article>
      </div>

      <div className="fx-comparison-grid">
        <div><span>Actual exchange rate</span><strong>{result?.realizedRateMinorPerUnit === null || !result ? 'Unavailable' : `${formatRate(result.realizedRateMinorPerUnit)} PKR/${invoice.invoiceCurrency}`}</strong><small>Rupees received per foreign currency unit</small></div>
        <div><span>Reference exchange rate</span><strong>{payout?.benchmarkRateMinorPerUnit === undefined ? 'Unavailable' : `${formatRate(payout.benchmarkRateMinorPerUnit)} PKR/${invoice.invoiceCurrency}`}</strong><small>{payout?.benchmarkRateSource || 'User-provided benchmark'}{payout?.benchmarkRateDate ? ` · ${payout.benchmarkRateDate}` : ''}</small></div>
        <div><span>Value at reference rate</span><strong>{formatMoney('PKR', result?.benchmarkValueMinor)}</strong><small>Estimated rupees at the reference rate</small></div>
        <div><span>Difference from reference</span><strong>{formatMoney('PKR', result?.differenceAgainstBenchmarkMinor)}</strong><small>{result?.differenceAgainstBenchmarkMinor === null || result?.differenceAgainstBenchmarkMinor === undefined ? 'Needs both benchmark and bank credit' : result.differenceAgainstBenchmarkMinor > 0 ? 'Actual credit is below the entered benchmark value' : 'Compared with the entered benchmark; not a guaranteed gain or loss'}</small></div>
      </div>

      {split && (
        <div className="fx-comparison-grid" aria-label="Fees versus FX-rate effect">
          <div><span>Total foreign fees</span><strong>{formatMoney(invoice.invoiceCurrency, split.totalForeignFeesMinor)}</strong><small>All recorded foreign fees</small></div>
          <div><span>PKR at applied rate</span><strong>{formatMoney('PKR', split.pkrAtAppliedRateMinor)}</strong><small>{split.appliedExchangeRateMinorPerUnit === null ? 'Applied rate not recorded' : `Applied ${formatRate(split.appliedExchangeRateMinorPerUnit)} PKR/${invoice.invoiceCurrency}`}</small></div>
          <div><span>Exchange rate difference</span><strong>{formatMoney('PKR', split.fxRateEffectMinor)}</strong><small>Difference caused by the exchange rate, excluding fees</small></div>
          <div><span>Total difference from reference</span><strong>{formatMoney('PKR', split.totalSpreadVsBenchmarkMinor)}</strong><small>Difference between expected and received rupees</small></div>
        </div>
      )}

      <footer className="fx-record-footer">
        <span>Provider ref: {payout?.providerReference || 'Not recorded'}</span>
        <span>Bank ref: {payout?.bankReference || 'Not recorded'}</span>
        <span>ePRC: {prc ? prcLabels[prc.status] : 'Missing'}</span>
      </footer>
      {(invoice.notes || invoice.supportingDocumentReferences?.length || prc?.reference) && (
        <div className="fx-notes">
          {prc?.reference && <p><strong>ePRC reference:</strong> {prc.reference}</p>}
          {invoice.supportingDocumentReferences?.length ? <p><strong>Supporting references:</strong> {invoice.supportingDocumentReferences.join(', ')}</p> : null}
          {invoice.notes && <p><strong>Notes:</strong> {invoice.notes}</p>}
          {prc?.note && <p><strong>Documentation note:</strong> {prc.note}</p>}
        </div>
      )}
    </article>
  )
}

export default function FXTracePage() {
  const [step, setStep] = useState(0)
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [form, setForm] = useState<FxForm | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [importForm, setImportForm] = useState({ reference: '', currency: 'USD', principal: '', fees: '', principalRate: '', feeRate: '', bankDebit: '', transferDate: '', expectedDate: '', paidAt: '', status: 'planned' as 'planned' | 'paid', bankReference: '', customs: '', customsDate: '', supplierBillId: '', purchaseOrderId: '', goodsReceiptId: '', variantId: '', quantity: '', landedTotal: '' })

  useEffect(() => {
    let active = true
    void getAllBusinessData().then((businessData) => {
      if (active) setData(businessData)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Shared business records could not be loaded.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const draft = useMemo(() => form ? toDraft(form) : null, [form])
  const calculation = useMemo(() => draft ? calculateFxPayout({
    invoiceCurrency: draft.invoiceCurrency,
    invoiceAmountMinor: draft.invoiceAmountMinor,
    providerFeeMinor: draft.providerFeeMinor,
    bankCreditMinor: draft.bankCreditMinor,
    benchmarkRateMinorPerUnit: draft.benchmarkRateMinorPerUnit,
  }) : null, [draft])

  if (loading) return <div className="page-content fxtrace-page"><p className="empty-copy">Loading shared foreign invoice and payout records…</p></div>
  if (error && !data) return <div className="page-content fxtrace-page"><div className="data-status" role="alert"><AlertTriangle size={16} />{error}</div></div>
  if (!data) return <div className="page-content fxtrace-page"><div className="data-status" role="alert">Shared business records are unavailable.</div></div>

  const business = data.businessProfiles[0]
  const startNew = () => {
    setError('')
    setStatus('')
    setForm(emptyForm())
  }
  const edit = (invoice: ExportInvoice) => {
    setError('')
    setStatus('')
    setForm(formFromRecord(invoice, data.fxPayouts.find((payout) => payout.exportInvoiceId === invoice.id), data.prcRecords.find((record) => record.exportInvoiceId === invoice.id)))
  }
  const cancel = () => {
    setForm(null)
    setError('')
  }
  const save = async () => {
    if (!draft) return
    setSaving(true)
    setError('')
    try {
      setData(await saveFxRecord(draft))
      setForm(null)
      setStatus('FX invoice and its current payout/documentation details were saved to shared business records.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The FX record could not be saved.')
    } finally {
      setSaving(false)
    }
  }
  const remove = async (invoice: ExportInvoice) => {
    if (!window.confirm(`Remove FX invoice ${invoice.reference} and its linked payout and ePRC register entry?`)) return
    setError('')
    setStatus('')
    try {
      setData(await deleteFxRecord(invoice.id))
      if (form?.id === invoice.id) setForm(null)
      setStatus(`FX invoice ${invoice.reference} and its linked records were removed.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The FX record could not be removed.')
    }
  }

  const saveImport = async () => {
    const parse = (value: string) => value.trim() ? Math.round(Number(value) * 100) : undefined
    const rate = (value: string) => value.trim() ? Math.round(Number(value) * 100) : undefined
    try {
      const draft: ImportFxPaymentDraft = {
        reference: importForm.reference,
        currency: importForm.currency as ImportFxPaymentDraft['currency'],
        principalMinor: parse(importForm.principal) ?? 0,
        foreignFeesMinor: parse(importForm.fees) ?? 0,
        principalRateMinorPerUnit: rate(importForm.principalRate),
        feeRateMinorPerUnit: rate(importForm.feeRate),
        bankDebitMinor: parse(importForm.bankDebit),
        customsFreightMinor: parse(importForm.customs) ?? 0,
        customsFreightDate: importForm.customsDate || undefined,
        transferDate: importForm.transferDate,
        expectedDate: importForm.expectedDate || undefined,
        paidAt: importForm.paidAt || undefined,
        status: importForm.status,
        bankReference: importForm.bankReference || undefined,
        supplierBillId: importForm.supplierBillId || undefined,
        purchaseOrderId: importForm.purchaseOrderId || undefined,
        goodsReceiptId: importForm.goodsReceiptId || undefined,
        skuAllocations: importForm.variantId ? [{ variantId: importForm.variantId, quantity: Math.floor(Number(importForm.quantity) || 0), landedCostMinor: parse(importForm.landedTotal) ?? 0 }] : [],
      }
      setData(await saveImportFxPayment(draft))
      setImportForm({ reference: '', currency: 'USD', principal: '', fees: '', principalRate: '', feeRate: '', bankDebit: '', transferDate: '', expectedDate: '', paidAt: '', status: 'planned', bankReference: '', customs: '', customsDate: '', supplierBillId: '', purchaseOrderId: '', goodsReceiptId: '', variantId: '', quantity: '', landedTotal: '' })
      setStatus('Outgoing supplier payment and its linked SKU cost history were saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The outgoing FX payment could not be saved.')
    }
  }
  const removeImport = async (id: string) => {
    if (!window.confirm('Remove this outgoing FX payment and its linked SKU cost-history rows?')) return
    try { setData(await deleteImportFxPayment(id)); setStatus('Outgoing FX payment and its linked cost-history rows were removed.') }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The outgoing FX payment could not be removed.') }
  }

  const updateForm = (patch: Partial<FxForm>) => setForm((current) => current ? { ...current, ...patch } : current)
  const invoices = [...data.exportInvoices].sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate))

  if (!business) {
    return <div className="page-content fxtrace-page"><div className="cash-empty-state"><CircleHelp size={22} /><h2>Create a business workspace to start tracking</h2><p>FXTRACE saves invoices, payouts and documentation references in your shared business record. Create a business from the Dashboard to begin.</p></div></div>
  }

  return (
    <div className="page-content fxtrace-page">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" />FOREIGN-PAYMENT TRACKING</div><h1>FXTRACE</h1><p className="page-description">Track foreign invoices, fees and bank receipts.</p></div>
        <span className="preview-badge"><span />Manual records · no live connections</span>
      </div>

      <section className="fx-disclaimer"><CircleHelp size={15} /><p>Track only information you enter. KAROBAR IQ does not connect to banks, providers or regulators and does not issue ePRCs. Benchmark comparisons use your entered rate and are illustrative, not official or guaranteed.</p></section>

      <nav className="workflow-nav" aria-label="FXTRACE views">{['Foreign invoices & payouts', 'Import remittances'].map((label, index) => <button type="button" key={label} aria-current={step === index ? "step" : undefined}  onClick={() => setStep(index)}><span className="workflow-number">{index + 1}</span>{label}</button>)}</nav>
      <section className="fx-records-section" aria-labelledby="fx-import-title" hidden={step !== 1}>
        <div className="sales-section-header"><div><span className="section-kicker">FOREIGN SUPPLIER PAYMENTS</span><h2 id="fx-import-title">Import payments and stock costs</h2></div></div>
        <p className="fx-disclaimer">Foreign payment amount and fees remain in the entered currency. Conversion rates are user-entered PKR per foreign unit; customs/freight and SKU allocations are PKR. Planned payments feed Cash Flow Radar once.</p>
        <div className="fx-form-grid">
          <label>Supplier invoice / remittance ref<input value={importForm.reference} onChange={(event) => setImportForm({ ...importForm, reference: event.target.value })} /></label>
          <label>Currency<select value={importForm.currency} onChange={(event) => setImportForm({ ...importForm, currency: event.target.value })}>{FX_CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}</select></label>
          <label>Foreign payment amount<input type="number" min="0.01" step="0.01" value={importForm.principal} onChange={(event) => setImportForm({ ...importForm, principal: event.target.value })} /></label>
          <label>Foreign fees<input type="number" min="0" step="0.01" value={importForm.fees} onChange={(event) => setImportForm({ ...importForm, fees: event.target.value })} /></label>
          <label>Payment exchange rate<input type="number" min="0.01" step="0.01" placeholder="PKR / foreign unit" value={importForm.principalRate} onChange={(event) => setImportForm({ ...importForm, principalRate: event.target.value })} /></label>
          <label>Fee conversion rate<input type="number" min="0.01" step="0.01" placeholder="PKR / foreign unit" value={importForm.feeRate} onChange={(event) => setImportForm({ ...importForm, feeRate: event.target.value })} /></label>
          <label>Actual bank payment in PKR (optional)<input type="number" min="0" step="0.01" value={importForm.bankDebit} onChange={(event) => setImportForm({ ...importForm, bankDebit: event.target.value })} /></label>
          <label>Transfer date<input type="date" value={importForm.transferDate} onChange={(event) => setImportForm({ ...importForm, transferDate: event.target.value })} /></label>
          <label>Payment status<select value={importForm.status} onChange={(event) => setImportForm({ ...importForm, status: event.target.value as 'planned' | 'paid' })}><option value="planned">Planned / expected</option><option value="paid">Paid / bank debit confirmed</option></select></label>
          <label>Expected debit date<input type="date" value={importForm.expectedDate} onChange={(event) => setImportForm({ ...importForm, expectedDate: event.target.value })} /></label>
          {importForm.status === 'paid' && <label>Actual debit date<input type="date" value={importForm.paidAt} onChange={(event) => setImportForm({ ...importForm, paidAt: event.target.value })} /></label>}
          <label>Bank debit reference<input value={importForm.bankReference} onChange={(event) => setImportForm({ ...importForm, bankReference: event.target.value })} /></label>
          <label>Customs / freight (PKR)<input type="number" min="0" step="0.01" value={importForm.customs} onChange={(event) => setImportForm({ ...importForm, customs: event.target.value })} /></label>
          <label>Customs / freight date<input type="date" value={importForm.customsDate} onChange={(event) => setImportForm({ ...importForm, customsDate: event.target.value })} /></label>
          <label>Supplier bill<select value={importForm.supplierBillId} onChange={(event) => setImportForm({ ...importForm, supplierBillId: event.target.value })}><option value="">Not linked</option>{data.supplierBills.map((bill) => <option key={bill.id} value={bill.id}>{bill.billNumber} · {bill.currency}</option>)}</select></label>
          <label>Purchase order<select value={importForm.purchaseOrderId} onChange={(event) => setImportForm({ ...importForm, purchaseOrderId: event.target.value })}><option value="">Not linked</option>{(data.purchaseOrders ?? []).map((po) => <option key={po.id} value={po.id}>{po.poNumber} · {po.currency}</option>)}</select></label>
          <label>Goods receipt<select value={importForm.goodsReceiptId} onChange={(event) => setImportForm({ ...importForm, goodsReceiptId: event.target.value })}><option value="">Not linked</option>{(data.goodsReceipts ?? []).map((receipt) => <option key={receipt.id} value={receipt.id}>{receipt.grnNumber}</option>)}</select></label>
          <label>Allocate to SKU<select value={importForm.variantId} onChange={(event) => setImportForm({ ...importForm, variantId: event.target.value })}><option value="">No cost allocation</option>{(data.productVariants ?? []).map((variant) => <option key={variant.id} value={variant.id}>{variant.sku}</option>)}</select></label>
          <label>Allocated units<input type="number" min="1" step="1" value={importForm.quantity} onChange={(event) => setImportForm({ ...importForm, quantity: event.target.value })} /></label>
          <label>Total landed cost allocation (PKR)<input type="number" min="0" step="0.01" value={importForm.landedTotal} onChange={(event) => setImportForm({ ...importForm, landedTotal: event.target.value })} /></label>
        </div>
        <button className="button-primary" type="button" onClick={() => void saveImport()}><Save size={14} /> Save planned supplier payment</button>
        {(data.importFxPayments ?? []).map((payment) => <article className="fx-record-card" key={payment.id}><div className="sales-section-header"><div><h3>{payment.reference}</h3><p>{payment.status} · {payment.currency} {formatMoney(payment.currency, payment.principalMinor)} principal · PKR debit {formatMoney('PKR', payment.bankDebitMinor)}{payment.purchaseOrderId ? ` · PO ${payment.purchaseOrderId}` : ''}{payment.goodsReceiptId ? ` · GRN ${payment.goodsReceiptId}` : ''}</p></div><button className="secondary-button fx-delete-button" type="button" onClick={() => void removeImport(payment.id)} aria-label={`Delete ${payment.reference}`}><Trash2 size={13} /></button></div><p>Foreign fees {formatMoney(payment.currency, payment.foreignFeesMinor)} · customs/freight {formatMoney('PKR', payment.customsFreightMinor)} · cost allocations {payment.skuAllocations.length}</p></article>)}
      </section>

      {status && <div className="data-status fx-status" role="status">{status}</div>}
      {error && <div className="data-status fx-error" role="alert"><AlertTriangle size={15} />{error}</div>}

      <section className="fx-records-section" aria-labelledby="fx-records-title" hidden={step !== 0}>
        <div className="sales-section-header">
          <div><span className="section-kicker">SHARED FOREIGN INVOICE RECORDS</span><h2 id="fx-records-title">Payment journey</h2></div>
          {!form && <button className="button-primary" type="button" onClick={startNew}><Plus size={14} /> Add FX invoice</button>}
        </div>

        {form && (
          <section className="fx-editor" aria-labelledby="fx-editor-title">
            <header className="sales-section-header"><div><span className="section-kicker">{form.id ? 'EDIT SHARED RECORD' : 'NEW SHARED RECORD'}</span><h2 id="fx-editor-title">{form.id ? 'Review foreign payment details' : 'Record a foreign invoice'}</h2></div><button className="secondary-button" type="button" onClick={cancel}><X size={13} /> Cancel</button></header>
            <div className="fx-form-grid">
              <label>Foreign invoice number<input required value={form.invoiceNumber} onChange={(event) => updateForm({ invoiceNumber: event.target.value })} /></label>
              <label>Linked shop order <span className="fx-optional">(optional)</span><select value={form.exportOrderId} onChange={(event) => updateForm({ exportOrderId: event.target.value })}><option value="">Not linked</option>{data.orders.map((order) => <option key={order.id} value={order.id}>{order.id} · {orderChannel(order)}</option>)}</select></label>
              <label>Invoice date<input required type="date" value={form.invoiceDate} onChange={(event) => updateForm({ invoiceDate: event.target.value })} /></label>
              <label>Foreign client <span className="fx-optional">(optional)</span><input value={form.clientName} onChange={(event) => updateForm({ clientName: event.target.value })} /></label>
              <label>Invoice currency<select value={form.invoiceCurrency} onChange={(event) => updateForm({ invoiceCurrency: event.target.value })}>{FX_CURRENCIES.map((currency) => <option value={currency} key={currency}>{currency}</option>)}</select></label>
              <label>Gross invoice amount ({form.invoiceCurrency})<input required type="number" min="0.01" step="0.01" value={form.invoiceAmount} onChange={(event) => updateForm({ invoiceAmount: event.target.value })} /></label>
              <label>Payment provider<input required value={form.provider} onChange={(event) => updateForm({ provider: event.target.value })} /></label>
              <label>Provider fee ({form.invoiceCurrency})<input required type="number" min="0" step="0.01" value={form.providerFee} onChange={(event) => updateForm({ providerFee: event.target.value })} /></label>
              <label>Platform fee ({form.invoiceCurrency}) <span className="fx-optional">(optional)</span><input type="number" min="0" step="0.01" value={form.platformFee} onChange={(event) => updateForm({ platformFee: event.target.value })} /></label>
              <label>Transfer fee ({form.invoiceCurrency}) <span className="fx-optional">(optional)</span><input type="number" min="0" step="0.01" value={form.transferFee} onChange={(event) => updateForm({ transferFee: event.target.value })} /></label>
              <label>Conversion fee ({form.invoiceCurrency}) <span className="fx-optional">(optional)</span><input type="number" min="0" step="0.01" value={form.conversionFee} onChange={(event) => updateForm({ conversionFee: event.target.value })} /></label>
              <label>Other fee ({form.invoiceCurrency}) <span className="fx-optional">(optional)</span><input type="number" min="0" step="0.01" value={form.otherFee} onChange={(event) => updateForm({ otherFee: event.target.value })} /></label>
              <label>Provider-applied exchange rate (PKR per 1 {form.invoiceCurrency}) <span className="fx-optional">(optional)</span><input type="number" min="0.0001" step="0.01" value={form.appliedExchangeRate} onChange={(event) => updateForm({ appliedExchangeRate: event.target.value })} /></label>
              <label>Payout date <span className="fx-optional">(optional)</span><input type="date" value={form.payoutDate} onChange={(event) => updateForm({ payoutDate: event.target.value })} /></label>
              <label>Expected PKR payout <span className="fx-optional">(provider advice)</span><input type="number" min="0" step="0.01" value={form.expectedBankCredit} onChange={(event) => updateForm({ expectedBankCredit: event.target.value })} /></label>
              <label>Provider reference <span className="fx-optional">(optional)</span><input value={form.providerReference} onChange={(event) => updateForm({ providerReference: event.target.value })} /></label>
              <label>Pakistani bank credit (PKR) <span className="fx-optional">(leave blank until received)</span><input type="number" min="0" step="0.01" value={form.bankCredit} onChange={(event) => updateForm({ bankCredit: event.target.value })} /></label>
              <label>Bank credit date <span className="fx-optional">(required with credit)</span><input type="date" value={form.bankCreditDate} onChange={(event) => updateForm({ bankCreditDate: event.target.value })} /></label>
              <label>Bank reference <span className="fx-optional">(optional)</span><input value={form.bankReference} onChange={(event) => updateForm({ bankReference: event.target.value })} /></label>
              <label>Reference exchange rate (PKR per 1 {form.invoiceCurrency}) <span className="fx-optional">(optional)</span><input type="number" min="0.01" step="0.01" value={form.benchmarkRate} onChange={(event) => updateForm({ benchmarkRate: event.target.value })} /></label>
              <label>Benchmark date <span className="fx-optional">(optional)</span><input type="date" value={form.benchmarkRateDate} onChange={(event) => updateForm({ benchmarkRateDate: event.target.value })} /></label>
              <label>Benchmark source <span className="fx-optional">(user-entered)</span><input value={form.benchmarkRateSource} onChange={(event) => updateForm({ benchmarkRateSource: event.target.value })} /></label>
              <label>ePRC reference <span className="fx-optional">(manual tracking only)</span><input value={form.eprcReference} onChange={(event) => updateForm({ eprcReference: event.target.value })} /></label>
              <label>ePRC documentation status<select value={form.eprcStatus} onChange={(event) => updateForm({ eprcStatus: event.target.value as PRCRecord['status'] })}><option value="missing">Missing</option><option value="documented">Reference recorded by user</option><option value="not_official">Not official</option><option value="demonstration_placeholder">Fictional demo placeholder</option></select></label>
              <label>Documentation note <span className="fx-optional">(optional)</span><input value={form.eprcNote} onChange={(event) => updateForm({ eprcNote: event.target.value })} /></label>
              <label className="fx-field-wide">Supporting document references <span className="fx-optional">(comma-separated, optional)</span><input value={form.supportingDocumentReferences} onChange={(event) => updateForm({ supportingDocumentReferences: event.target.value })} /></label>
              <label className="fx-field-wide">Notes <span className="fx-optional">(optional)</span><textarea rows={3} value={form.notes} onChange={(event) => updateForm({ notes: event.target.value })} /></label>
            </div>

            <div className="fx-live-calculation" aria-live="polite">
              <div><span>Net payout</span><strong>{calculation?.valid ? formatMoney(form.invoiceCurrency, calculation.calculation.netPayoutMinor) : 'Enter a valid invoice and fee'}</strong><small>Invoice amount after fees</small></div>
              <div><span>Actual exchange rate</span><strong>{calculation?.valid && calculation.calculation.realizedRateMinorPerUnit !== null ? `${formatRate(calculation.calculation.realizedRateMinorPerUnit)} PKR/${form.invoiceCurrency}` : 'Unavailable'}</strong><small>Requires a bank credit and positive net payout</small></div>
              <div><span>Value at reference rate</span><strong>{formatMoney('PKR', calculation?.valid ? calculation.calculation.benchmarkValueMinor : null)}</strong><small>Estimated rupees at the reference rate</small></div>
              <div><span>Difference from reference</span><strong>{formatMoney('PKR', calculation?.valid ? calculation.calculation.differenceAgainstBenchmarkMinor : null)}</strong><small>Requires both a benchmark and bank credit</small></div>
            </div>
            {calculation && !calculation.valid && (form.invoiceAmount.trim() || form.providerFee.trim() || form.bankCredit.trim() || form.benchmarkRate.trim()) && <p className="fx-calculation-error" role="status">{calculation.error}</p>}
            <div className="form-actions"><button className="button-primary" type="button" onClick={() => void save()} disabled={saving}><Save size={13} /> {saving ? 'Saving…' : 'Save FX record'}</button></div>
          </section>
        )}

        {invoices.length ? <div className="fx-record-list">{invoices.map((invoice) => (
          <RecordSummary
            invoice={invoice}
            payout={data.fxPayouts.find((record) => record.exportInvoiceId === invoice.id)}
            prc={data.prcRecords.find((record) => record.exportInvoiceId === invoice.id)}
            onEdit={() => edit(invoice)}
            onDelete={() => void remove(invoice)}
            key={invoice.id}
          />
        ))}</div> : !form ? (
          <div className="fx-empty-state"><ArrowDownToLine size={20} /><strong>No foreign invoices recorded</strong><p>Add an invoice to follow fees, payout, bank credit and manually tracked documentation. Nothing is imported or fabricated automatically.</p><button className="secondary-button" type="button" onClick={startNew}><Plus size={13} /> Add first FX invoice</button></div>
        ) : null}
      </section>
      <p className="fx-footnote"><ArrowUpRight size={13} /> Monetary values use cents/paisa. Rates are stored and shown to two decimal places. FXTRACE is a manual record-keeping aid, not an official banking or regulatory integration.</p>
    </div>
  )
}

