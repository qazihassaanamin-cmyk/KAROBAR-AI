import { isGuidedDemo, loadDemoDocuments } from '../data/demoReady'
import { downloadPracticeDocument, downloadPracticeWorkbook, practiceDocuments } from '../data/tutorialFiles'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileText, Flag, RefreshCw, Upload } from 'lucide-react'
import { getAllBusinessData } from '../services/database'
import type { DocumentLinkKind, DocumentVerificationStatus, ExtractedDocumentFields, SharedBusinessData, SourceDocument } from '../types/data'
import {
  ALLOWED_DOCUMENT_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
  suggestFieldsFromFileName,
} from '../domain/documentVerification'
import {
  deleteSourceDocument,
  editDocumentFields,
  getDocumentBlob,
  linkDocumentToExpense,
  linkDocumentToBusinessRecord,
  postExpenseFromVerifiedDocument,
  reviewDocument,
  saveExtractedFields,
  setDocumentStatus,
  unlinkDocumentFromExpense,
  uploadSourceDocument,
} from '../services/documentRepository'
import type { ReviewFieldsInput } from '../services/documentRepository'

const statusLabels: Record<DocumentVerificationStatus, string> = {
  verified: 'Verified',
  needs_review: 'Needs review',
  flagged: 'Flagged',
}

const kindLabels: Record<DocumentLinkKind, string> = {
  expense: 'Expense',
  supplier_bill: 'Supplier bill',
  purchase: 'Purchase',
  payment: 'Payment',
}

function fieldsFromDocument(document: SourceDocument): ReviewFieldsInput {
  const source = document.confirmedFields ?? document.extractedFields ?? {}
  return {
    vendor: source.vendor ?? '',
    documentReference: source.documentReference ?? '',
    date: source.date ?? '',
    currency: source.currency ?? 'PKR',
    subtotal: source.subtotal,
    tax: source.tax,
    fee: source.fee,
    total: source.total,
    lineItems: source.lineItems,
  }
}

function numberOrUndefined(value: string): number | undefined {
  if (!value.trim()) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export default function ReceiptVerificationPage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [status, setStatus] = useState('')
  const [queueFilter, setQueueFilter] = useState<SourceDocument['status'] | 'all'>('all')
  const [selectedId, setSelectedId] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')
  const [previewForId, setPreviewForId] = useState('')
  const [previewError, setPreviewError] = useState('')
  const [form, setForm] = useState<ReviewFieldsInput>({ currency: 'PKR' })
  const [uploadKind, setUploadKind] = useState<DocumentLinkKind>('expense')
  const [uploadExpenseId, setUploadExpenseId] = useState('')
  const [uploadRecordId, setUploadRecordId] = useState('')
  const [suggestedFields, setSuggestedFields] = useState<ExtractedDocumentFields | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const refresh = async () => {
    try { setData(await getAllBusinessData()) }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Documents could not be read.') }
  }

  useEffect(() => {
    let active = true
    void getAllBusinessData()
      .then((saved) => { if (active) setData(saved) })
      .catch((error) => { if (active) setStatus(error instanceof Error ? error.message : 'Documents could not be read.') })
    return () => { active = false }
  }, [])

  const selected = useMemo(() => data?.sourceDocuments.find((doc) => doc.id === selectedId) ?? null, [data, selectedId])
  const [formForId, setFormForId] = useState('')

  // Load the form from the selected document when the selection changes.
  if (selected && formForId !== `${selected.id}:${selected.updatedAt}`) {
    // Sync the editable form once per document revision (render-time, not in an effect).
    setFormForId(`${selected.id}:${selected.updatedAt}`)
    setForm(fieldsFromDocument(selected))
  }

  useEffect(() => {
    let objectUrl = ''
    let active = true
    if (!selected) return
    void getDocumentBlob(selected.id).then((blob) => {
      if (!active) return
      if (!blob) {setPreviewUrl('');setPreviewError('Original file is missing. Upload it again.');return}
      try {
        const file = new File([blob.data], blob.fileName, { type: blob.mimeType })
        objectUrl = URL.createObjectURL(file)
        setPreviewUrl(objectUrl)
        setPreviewForId(selected.id)
        setPreviewError('')
      } catch {
        setPreviewError('The preview could not be displayed. The original file is still stored.')
      }
    }).catch(() => { if (active) {setPreviewUrl('');setPreviewError('The stored file could not be read.')} })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [selected])

  const run = async (action: () => Promise<unknown>, success: string) => {
    try { await action(); await refresh(); setStatus(success) }
    catch (error) { await refresh(); setStatus(error instanceof Error ? error.message : 'The action could not be completed.') }
  }

  const handleFile = async (file?: File) => {
    if (!file) return
    setSuggestedFields(null)
    try {
      const buffer = await file.arrayBuffer()
      const created = await uploadSourceDocument({
        fileName: file.name,
        mimeType: file.type,
        buffer,
        kind: uploadKind,
        linkedExpenseId: uploadKind === 'expense' ? uploadExpenseId || undefined : undefined,
      })
      if (uploadKind !== 'expense' && uploadRecordId) await linkDocumentToBusinessRecord(created.id, uploadKind, uploadRecordId)
      await refresh()
      setSelectedId(created.id)
      setStatus(`Document uploaded and stored as "${statusLabels[created.status]}". Confirm its details to verify it.`)
      setSuggestedFields(suggestFieldsFromFileName(file.name))
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The file could not be uploaded.')
    }
  }

  if (!data) return <div className="page-content module-content"><p>Loading documents…</p></div>

  const documents = data.sourceDocuments
  const counts: Record<DocumentVerificationStatus, number> = {
    verified: documents.filter((doc) => doc.status === 'verified').length,
    needs_review: documents.filter((doc) => doc.status === 'needs_review').length,
    flagged: documents.filter((doc) => doc.status === 'flagged').length,
  }

  const saveFields = () => {
    if (!selected) return
    void run(() => editDocumentFields(selected.id, form), 'Fields saved. Review the checks, then confirm to verify.')
  }

  return (
    <div className="page-content document-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />SOURCE-DOCUMENT VERIFICATION</div>
          <h1>Document Verification</h1>
          <p className="page-description">Attach receipts and bills, then review and verify them.</p>
        </div>
        {isGuidedDemo(data)&&<button className="secondary-button" onClick={()=>void run(loadDemoDocuments,'Practice documents ready.')}>Load practice documents</button>}
      </div>

      {data.businessProfiles[0]?.provenance === 'demo' && <details className="overview-panel practice-documents">
        <summary>Practice files</summary>
        <div className="template-actions"><button className="secondary-button" onClick={() => downloadPracticeWorkbook(data)}>Business records Excel</button>
          {practiceDocuments(data).map(doc => <button key={doc.recordId} className="secondary-button" onClick={() => downloadPracticeDocument(doc)}>{doc.name} PDF</button>)}
        </div>
        <div className="template-actions">{practiceDocuments(data).map(doc => <button key={doc.recordId} className="secondary-button" onClick={() => void run(async () => {
          await loadDemoDocuments();const current=await getAllBusinessData();const saved=current.sourceDocuments.find(d=>d.linkedExpenseId===doc.recordId||d.linkedSupplierBillId===doc.recordId||d.linkedPaymentRecordId===doc.recordId);if(saved)setSelectedId(saved.id)
        },doc.name+' ready for review.')}>Open {doc.name.toLowerCase()}</button>)}</div>
      </details>}
      <div className="reconciliation-summary">
        <div><span>Verified</span><strong>{counts.verified}</strong></div>
        <div><span>Needs review</span><strong>{counts.needs_review}</strong></div>
        <div><span>Flagged</span><strong>{counts.flagged}</strong></div>
        <div><span>Total documents</span><strong>{documents.length}</strong></div>
      </div>

      {status && <div className="data-status sales-status" role="status"><span>{status}</span></div>}

      <div className="document-workspace"><section className="import-section">
        <div className="sales-section-header"><div><span className="section-kicker">ATTACH A DOCUMENT</span><h2>Upload a receipt or bill</h2></div><span className="section-aside">JPG, JPEG, PNG, WebP, PDF · 10 MB maximum</span></div>
        <div className="allocation-form">
          <label>Document type<select value={uploadKind} onChange={(event) => setUploadKind(event.target.value as DocumentLinkKind)}>{(Object.keys(kindLabels) as DocumentLinkKind[]).map((kind) => <option key={kind} value={kind}>{kindLabels[kind]}</option>)}</select></label>
          {uploadKind === 'expense' ? <label>Attach to existing expense (optional)<select value={uploadExpenseId} onChange={(event) => setUploadExpenseId(event.target.value)}><option value="">Do not link</option>{data.expenses.map((expense) => <option key={expense.id} value={expense.id}>{expense.description} · PKR {(expense.amountMinor / 100).toFixed(2)}</option>)}</select></label> : <label>Attach to existing {kindLabels[uploadKind].toLowerCase()} (optional)<select value={uploadRecordId} onChange={(event) => setUploadRecordId(event.target.value)}><option value="">Do not link</option>{uploadKind === 'supplier_bill' ? data.supplierBills.map((bill) => <option key={bill.id} value={bill.id}>{bill.billNumber} · {bill.currency} {(bill.amountMinor / 100).toFixed(2)}</option>) : uploadKind === 'purchase' ? [...(data.purchaseOrders ?? []).map((po) => ({ id: po.id, label: `PO ${po.poNumber}` })), ...(data.goodsReceipts ?? []).map((receipt) => ({ id: receipt.id, label: `Receipt ${receipt.grnNumber}` }))].map((record) => <option key={record.id} value={record.id}>{record.label}</option>) : data.paymentRecords.map((payment) => <option key={payment.id} value={payment.id}>{payment.payerReference} · {payment.currency} {(payment.amountMinor / 100).toFixed(2)}</option>)}</select></label>}
        </div>
        <label className="file-drop"><Upload size={19} /><span>Choose a receipt or PDF</span><input ref={fileInputRef} type="file" accept={ALLOWED_DOCUMENT_TYPES.map((type) => `.${type.ext}`).join(',')} onChange={(event) => { const file = event.target.files?.[0]; event.currentTarget.value = ''; void handleFile(file) }} /></label>
        <p className="empty-copy">Accepted: JPG, JPEG, PNG, WebP and PDF up to {Math.round(MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024))} MB. Files are validated by type and content and stored locally in IndexedDB; nothing is executed or sent to AI.</p>
        {suggestedFields && !selected?.extractedFields && (
          <div className="copilot-response">
            <strong>Suggested fields from the file name (not verified — please review)</strong>
            <p>{JSON.stringify(suggestedFields)}</p>
            <button type="button" className="secondary-button" onClick={() => { if (selected) void run(() => saveExtractedFields(selected.id, suggestedFields), 'Suggested fields recorded for review. Confirmation is still required.') }}>Use these suggestions for review</button>
          </div>
        )}
      </section>

      <section className="settlement-panel">
        <div className="sales-section-header"><div><span className="section-kicker">DOCUMENTS</span><h2>Verification queue</h2></div></div>
        <div className="sales-tabs" aria-label="Document status filter">{(['all', 'needs_review', 'verified', 'flagged'] as const).map((filter) => <button type="button" key={filter} className={`sales-tab${queueFilter === filter ? ' active' : ''}`} aria-pressed={queueFilter === filter} onClick={() => setQueueFilter(filter)}>{filter === 'all' ? 'All' : statusLabels[filter]}</button>)}</div>
        {documents.some((doc) => queueFilter === "all" || doc.status === queueFilter) ? (
          <div className="responsive-table"><table><thead><tr><th>Document</th><th>Type</th><th>Status</th><th>Total</th><th>Linked</th><th></th></tr></thead><tbody>
            {documents.filter((doc) => queueFilter === "all" || doc.status === queueFilter).map((doc) => (
              <tr key={doc.id}>
                <td><strong>{doc.name}</strong><br /><small>{doc.fileName}</small></td>
                <td>{kindLabels[doc.kind]}</td>
                <td><span className={`stock-status ${doc.status === 'flagged' ? 'low' : ''}`}>{statusLabels[doc.status]}</span></td>
                <td>{doc.confirmedFields?.total !== undefined ? `PKR ${doc.confirmedFields.total.toFixed(2)}` : doc.extractedFields?.total !== undefined ? `${doc.extractedFields.total.toFixed(2)} (suggested)` : '—'}</td>
                <td>{doc.linkedExpenseId ? 'Expense' : doc.linkedSupplierBillId ? 'Supplier bill' : doc.linkedPurchaseOrderId || doc.linkedGoodsReceiptId ? 'Purchase / receipt' : doc.linkedPaymentRecordId ? 'Payment' : '—'}</td>
                <td><button type="button" className="text-button" onClick={() => setSelectedId(doc.id)}>Open</button></td>
              </tr>
            ))}
          </tbody></table></div>
        ) : <p className="empty-copy">No documents here. Upload one or choose All.</p>}
      </section>

      </div>
      {selected && (
        <section className="settlement-panel">
          <div className="sales-section-header">
            <div><span className="section-kicker">REVIEW</span><h2>{selected.name} · {statusLabels[selected.status]}</h2></div>
            <span className="section-aside">Original stored: {selected.fileSizeBytes} bytes</span>
          </div>

          <div className="settlement-grid">
            <div>
              <h3 className="subsection-title">Original document</h3>
              {previewError && <p className="copilot-error" role="alert">{previewError}</p>}
              {previewUrl && previewForId === selected.id ? (
                selected.mimeType === 'application/pdf'
                  ? <div className="form-actions"><a className="secondary-button" href={previewUrl} target="_blank" rel="noreferrer"><FileText size={14} />Open PDF</a><a className="secondary-button" href={previewUrl} download={selected.fileName}>Download PDF</a></div>
                  : <img src={previewUrl} alt={`Original document ${selected.fileName}`} style={{ maxWidth: '100%', borderRadius: 6, border: '1px solid #e1e9e1' }} />
              ) : <p className="empty-copy">Loading original…</p>}
              <p className="empty-copy">Your original file is kept.</p>
            </div>

            <div>
              <h3 className="subsection-title">Check details</h3>
              <div className="allocation-form">
                <label>Vendor<input type="text" value={form.vendor ?? ''} onChange={(event) => setForm({ ...form, vendor: event.target.value })} /></label>
                <label>Document reference<input type="text" value={form.documentReference ?? ''} onChange={(event) => setForm({ ...form, documentReference: event.target.value })} /></label>
                <label>Date<input type="date" value={form.date ?? ''} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label>
                <label>Currency<input type="text" value={form.currency ?? ''} onChange={(event) => setForm({ ...form, currency: event.target.value.toUpperCase() })} /></label>
                <label>Subtotal<input type="number" min="0" step="0.01" value={form.subtotal ?? ''} onChange={(event) => setForm({ ...form, subtotal: numberOrUndefined(event.target.value) })} /></label>
                <label>Tax<input type="number" min="0" step="0.01" value={form.tax ?? ''} onChange={(event) => setForm({ ...form, tax: numberOrUndefined(event.target.value) })} /></label>
                <label>Fee<input type="number" min="0" step="0.01" value={form.fee ?? ''} onChange={(event) => setForm({ ...form, fee: numberOrUndefined(event.target.value) })} /></label>
                <label>Total<input type="number" min="0" step="0.01" value={form.total ?? ''} onChange={(event) => setForm({ ...form, total: numberOrUndefined(event.target.value) })} /></label>
              </div>
              <div className="form-actions">
                <button type="button" className="secondary-button" onClick={saveFields}>Save fields</button>
                <button type="button" className="secondary-button" onClick={() => void run(() => reviewDocument(selected.id), 'Re-validated. Review the checks before confirming.')}><RefreshCw size={14} />Re-check</button>
              </div>

              <h3 className="subsection-title">Checks</h3>
              {selected.validationIssues.length ? (
                <ul className="scope-list">{selected.validationIssues.map((issue) => <li key={issue.code}><AlertTriangle size={13} /> [{issue.severity}] {issue.message}</li>)}</ul>
              ) : <p className="empty-copy">No validation issues detected in the current fields.</p>}

              <h3 className="subsection-title">Confirm document</h3>
              <div className="form-actions">
                <button type="button" className="secondary-button" onClick={() => void run(() => setDocumentStatus(selected.id, 'needs_review', { note: 'Moved to needs review by user.' }), 'Document set to needs review.')}>Needs review</button>
                <button type="button" className="secondary-button" onClick={() => void run(() => setDocumentStatus(selected.id, 'flagged', { note: 'Flagged by user.' }), 'Document flagged.')}><Flag size={14} />Flag</button>
                <button type="button" className="button-primary" onClick={() => void run(async () => {await editDocumentFields(selected.id,form);await setDocumentStatus(selected.id, 'verified', { confirm: true, note: 'Verified after user confirmation and validation.' })}, 'Document verified.')}><CheckCircle2 size={14} />Confirm &amp; verify</button>
              </div>
              <p className="empty-copy">You confirm the details. This does not prove the document is genuine.</p>

              <h3 className="subsection-title">Link &amp; ledger</h3>
              <div className="form-actions">
                {selected.linkedExpenseId ? (
                  <button type="button" className="secondary-button" onClick={() => void run(() => unlinkDocumentFromExpense(selected.id), 'Unlinked from expense.')}>Unlink expense</button>
                ) : selected.linkedSupplierBillId || selected.linkedPurchaseOrderId || selected.linkedGoodsReceiptId || selected.linkedPaymentRecordId ? <span className="section-aside">Linked to a saved business record</span> : selected.kind === 'expense' ? (
                  <select value={uploadExpenseId} onChange={(event) => setUploadExpenseId(event.target.value)}>
                    <option value="">Select expense to link</option>
                    {data.expenses.map((expense) => <option key={expense.id} value={expense.id}>{expense.description} · PKR {(expense.amountMinor / 100).toFixed(2)}</option>)}
                  </select>
                ) : <><select value={uploadRecordId} onChange={(event) => setUploadRecordId(event.target.value)}><option value="">Select a saved {kindLabels[selected.kind].toLowerCase()}</option>{selected.kind === 'supplier_bill' ? data.supplierBills.map((bill) => <option key={bill.id} value={bill.id}>{bill.billNumber}</option>) : selected.kind === 'purchase' ? [...(data.purchaseOrders ?? []).map((po) => ({ id: po.id, label: `PO ${po.poNumber}` })), ...(data.goodsReceipts ?? []).map((receipt) => ({ id: receipt.id, label: `Receipt ${receipt.grnNumber}` }))].map((record) => <option key={record.id} value={record.id}>{record.label}</option>) : data.paymentRecords.map((payment) => <option key={payment.id} value={payment.id}>{payment.payerReference} · {payment.currency} {(payment.amountMinor / 100).toFixed(2)}</option>)}</select><button type="button" className="secondary-button" disabled={!uploadRecordId} onClick={() => void run(() => linkDocumentToBusinessRecord(selected.id, selected.kind as 'supplier_bill' | 'purchase' | 'payment', uploadRecordId), 'Document linked to the saved business record.')}>Link document</button></>}
                {selected.kind === 'expense' && !selected.linkedExpenseId && <button type="button" className="secondary-button" disabled={!uploadExpenseId} onClick={() => void run(() => linkDocumentToExpense(selected.id, uploadExpenseId, selected.kind), 'Linked to expense.')}>Link to expense</button>}
                <button type="button" className="button-primary" disabled={selected.status !== 'verified' || Boolean(selected.linkedExpenseId || selected.linkedSupplierBillId || selected.linkedPurchaseOrderId || selected.linkedGoodsReceiptId || selected.linkedPaymentRecordId)} onClick={() => void run(() => postExpenseFromVerifiedDocument(selected.id), 'Verified document posted to the ledger as an expense.')}>Post verified document to ledger</button>
              </div>
              <p className="empty-copy">Linked documents do not create another expense.</p>
            </div>
          </div>

          <h3 className="subsection-title">Audit history</h3>
          <div className="responsive-table"><table><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Status</th><th>Note</th></tr></thead><tbody>
            {selected.audit.map((entry) => (
              <tr key={entry.id}><td>{entry.at.slice(0, 19).replace('T', ' ')}</td><td>{entry.actor}</td><td>{entry.action}</td><td>{entry.previousStatus ? `${entry.previousStatus} → ` : ''}{entry.newStatus ?? '—'}</td><td>{entry.note ?? '—'}{entry.changes ? ` · ${JSON.stringify(entry.changes)}` : ''}</td></tr>
            ))}
          </tbody></table></div>
          <div className="form-actions">
            <button type="button" className="text-button" onClick={() => { if (window.confirm('Delete this document and its stored file? The audit history will be lost.')) void run(() => deleteSourceDocument(selected.id), 'Document deleted.') }}>Delete document</button>
          </div>
        </section>
      )}
    </div>
  )
}

