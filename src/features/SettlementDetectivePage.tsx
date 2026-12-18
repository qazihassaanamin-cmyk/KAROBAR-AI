import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, RefreshCw, Trash2, Upload } from 'lucide-react'
import { getAllBusinessData } from '../services/database'
import type { ImportBatch, SharedBusinessData } from '../types/data'
import { calculateReconciliationSummary } from '../domain/settlement'
import {
  getHeaderRows,
  guessMappings,
  matrixToObjects,
  normalizeDate,
  parseImportFile,
  parseMinorAmount,
  stringReference,
  type ImportTarget,
  type ParsedImport,
  type PreviewRow,
  downloadStandardImportTemplate,
} from '../services/importService'
import { createBankAllocation, importBankRows, importCourierRows, removeBankAllocation } from '../services/settlementRepository'

const r = (amountMinor: number) => (amountMinor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })

function targetFields(target: ImportTarget): Array<{ key: string; label: string; required: boolean }> {
  return target === 'courierSettlementLines'
    ? [
        { key: 'order_id', label: 'Order ID', required: true },
        { key: 'reported_net', label: 'Reported net', required: true },
        { key: 'expected_net', label: 'Expected net', required: false },
        { key: 'currency', label: 'Currency', required: true },
        { key: 'courier_name', label: 'Courier name', required: false },
        { key: 'settlement_date', label: 'Settlement date', required: false },
        { key: 'batch_reference', label: 'Batch reference', required: false },
      ]
    : [
        { key: 'bank_reference', label: 'Bank reference', required: true },
        { key: 'posted_date', label: 'Posted date', required: true },
        { key: 'amount', label: 'Amount', required: true },
        { key: 'currency', label: 'Currency', required: true },
        { key: 'direction', label: 'Direction', required: true },
      ]
}

function mappingForHeaders(headers: string[], target: ImportTarget): Record<string, string> {
  const headerToField = guessMappings(headers, target)
  const fieldToHeader: Record<string, string> = {}
  Object.entries(headerToField).forEach(([header, field]) => { fieldToHeader[field] = header })
  return fieldToHeader
}

export default function SettlementDetectivePage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [status, setStatus] = useState('')
  const [target, setTarget] = useState<ImportTarget>('courierSettlementLines')
  const [parsed, setParsed] = useState<ParsedImport | null>(null)
  const [worksheet, setWorksheet] = useState('')
  const [headerRow, setHeaderRow] = useState(1)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [fileLoading, setFileLoading] = useState(false)
  const [allocationBankId, setAllocationBankId] = useState('')
  const [allocationLineId, setAllocationLineId] = useState('')
  const [allocationAmount, setAllocationAmount] = useState('')

  const refresh = async () => {
    try { setData(await getAllBusinessData()) }
    catch (error) { setStatus(error instanceof Error ? error.message : 'The reconciliation records could not be read.') }
  }

  useEffect(() => {
    let active = true
    void getAllBusinessData()
      .then((savedData) => { if (active) setData(savedData) })
      .catch((error) => { if (active) setStatus(error instanceof Error ? error.message : 'The reconciliation records could not be read.') })
    return () => { active = false }
  }, [])

  const matrix = useMemo(() => {
    if (!parsed) return []
    return parsed.worksheetMatrices[worksheet] ?? parsed.worksheetMatrices[parsed.worksheetNames[0]] ?? []
  }, [parsed, worksheet])

  const headers = useMemo(() => {
    if (!matrix.length) return []
    const index = Math.max(0, headerRow - 1)
    return (matrix[index] ?? []).map((value, columnIndex) => String(value ?? '').trim() || `Column ${columnIndex + 1}`)
  }, [matrix, headerRow])

  const preview = useMemo<PreviewRow[]>(() => {
    if (!parsed || !headers.length) return []
    const index = Math.max(0, headerRow - 1)
    const rows = matrixToObjects(matrix, index)
    if (!data) return []

    return rows.map((row, rowIndex) => {
      const values: Record<string, unknown> = {}
      const errors: string[] = []
      let duplicate = false

      targetFields(target).forEach((field) => {
        const sourceHeader = mapping[field.key]
        values[field.key] = sourceHeader ? row[sourceHeader] : ''
      })

      if (target === 'courierSettlementLines') {
        const orderId = stringReference(values.order_id)
        const reported = parseMinorAmount(values.reported_net)
        const expected = parseMinorAmount(values.expected_net)
        const fallbackExpected = data.orders.find((order) => order.id === orderId)?.expectedNetSettlementMinor
        if (!orderId) errors.push('Order ID is required.')
        if (reported === null || reported < 0) errors.push('Reported net must be a valid amount.')
        if (values.currency && String(values.currency).trim().toUpperCase() !== 'PKR') errors.push('Only PKR currency is accepted.')
        if (expected === null && fallbackExpected === undefined) { /* expected may use existing order */ }
        if (orderId) {
          duplicate = data.courierSettlementLines.some((line) => line.orderId === orderId && line.reportedNetMinor === reported)
        }
        values.expected_net = expected ?? fallbackExpected ?? 0
        values.currency = 'PKR'
      } else {
        const bankReference = stringReference(values.bank_reference)
        const postedDate = normalizeDate(values.posted_date)
        const amount = parseMinorAmount(values.amount)
        const direction = String(values.direction ?? '').trim().toLowerCase()
        if (!bankReference) errors.push('Bank reference is required.')
        if (!postedDate) errors.push('Posted date is invalid.')
        if (amount === null || amount < 0) errors.push('Amount must be a valid number.')
        if (!['credit', 'debit'].includes(direction)) errors.push('Direction must be credit or debit.')
        if (values.currency && String(values.currency).trim().toUpperCase() !== 'PKR') errors.push('Only PKR currency is accepted.')
        duplicate = Boolean(bankReference && data.bankTransactions.some((transaction) => transaction.bankReference === bankReference && transaction.amountMinor === amount && transaction.postedAt === postedDate))
      }

      targetFields(target).filter((field) => field.required).forEach((field) => {
        if (!mapping[field.key]) errors.push(`Map the ${field.label} column.`)
      })

      return { sourceRow: rowIndex + headerRow + 1, values, accepted: errors.length === 0 && !duplicate, duplicate, errors }
    })
  }, [parsed, headers, matrix, headerRow, mapping, target, data])

  const confirmImport = async () => {
    if (!parsed || !preview.length) return
    const accepted = preview.filter((row) => row.accepted)
    if (!accepted.length) { setStatus('No accepted rows. Fix mapping or invalid data before confirming.') ; return }

    const batch: ImportBatch = {
      id: `import-${crypto.randomUUID()}`,
      fileName: parsed.fileName,
      format: parsed.format,
      importedAt: new Date().toISOString(),
      targetStore: target,
      rowCount: preview.length,
      acceptedRowCount: accepted.length,
      rejectedRowCount: preview.filter((row) => !row.accepted).length,
      duplicateRowCount: preview.filter((row) => row.duplicate).length,
      worksheetName: worksheet,
      headerRow,
      fileSizeBytes: parsed.fileSizeBytes,
      status: 'confirmed',
      rejectedRows: preview.filter((row) => !row.accepted).map((row) => ({ sourceRow: row.sourceRow, reason: row.errors.join(' ') || 'Duplicate record.' })),
    }

    try {
      if (target === 'courierSettlementLines') {
        await importCourierRows(accepted.map((row) => {
          const orderId = stringReference(row.values.order_id)
          const expected = Number(row.values.expected_net ?? 0)
          const settlementDate = normalizeDate(row.values.settlement_date) ?? undefined
          return {
            orderId,
            courierName: String(row.values.courier_name || 'Imported Courier').trim(),
            batchReference: stringReference(row.values.batch_reference) || undefined,
            expectedNetMinor: expected,
            reportedNetMinor: parseMinorAmount(row.values.reported_net) ?? 0,
            settlementDate,
            sourceImportId: batch.id,
            sourceWorksheet: worksheet,
            sourceRow: row.sourceRow,
          }
        }), batch)
      } else {
        await importBankRows(accepted.map((row) => ({
          bankReference: stringReference(row.values.bank_reference),
          postedDate: normalizeDate(row.values.posted_date)!,
          amountMinor: parseMinorAmount(row.values.amount) ?? 0,
          currency: 'PKR',
          direction: String(row.values.direction).toLowerCase() as 'credit' | 'debit',
          sourceImportId: batch.id,
          sourceWorksheet: worksheet,
          sourceRow: row.sourceRow,
        })), batch)
      }
      await refresh()
      setStatus(`Import confirmed: ${accepted.length} accepted, ${batch.rejectedRowCount} rejected, ${batch.duplicateRowCount} duplicate.`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The import could not be saved.')
    }
  }

  const handleFile = async (file?: File) => {
    if (!file) return
    setFileLoading(true)
    setStatus('')
    try {
      const next = await parseImportFile(file)
      const nextWorksheet = next.worksheetNames[0] ?? ''
      setParsed(next)
      setWorksheet(nextWorksheet)
      setHeaderRow(1)
      const matrixForSheet = next.worksheetMatrices[nextWorksheet] ?? []
      const nextHeaders = (matrixForSheet[0] ?? []).map((value, columnIndex) => String(value ?? '').trim() || `Column ${columnIndex + 1}`)
      setMapping(mappingForHeaders(nextHeaders, target))
    } catch (error) {
      setParsed(null)
      setStatus(error instanceof Error ? error.message : 'The file could not be read.')
    } finally {
      setFileLoading(false)
    }
  }

  if (!data) return <div className="page-content module-content"><p>Loading reconciliation records…</p></div>

  const summary = calculateReconciliationSummary(data)

  return (
    <div className="page-content settlement-page">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" />SETTLEMENT DETECTIVE · PHASE 4</div><h1>Reconcile orders, couriers and banks.</h1><p className="page-description">Imported records remain separate from manual allocations. No row is confirmed until you review and approve it.</p></div>
        <span className="preview-badge"><span />Phase 4 active</span>
      </div>

      <section className="reconciliation-summary"><div><span>Expected settlement</span><strong>PKR {r(summary.expectedMinor)}</strong></div><div><span>Courier reported</span><strong>PKR {r(summary.courierReportedMinor)}</strong></div><div><span>Bank received</span><strong>PKR {r(summary.bankReceivedMinor)}</strong></div><div><span>Unexpected deduction</span><strong>PKR {r(summary.unexpectedCourierDeductionMinor)}</strong></div><div><span>Bank outstanding</span><strong>PKR {r(summary.bankOutstandingMinor)}</strong></div><div><span>Total difference</span><strong>PKR {r(summary.totalDifferenceMinor)}</strong></div></section>

      {status && <div className="data-status sales-status" role="status"><span>{status}</span></div>}

      <section className="import-section">
        <div className="sales-section-header"><div><span className="section-kicker">STANDARD IMPORT</span><h2>Upload CSV or Excel</h2></div><span className="section-aside">.xlsx, .xls or .csv · 10 MB maximum</span></div>
        <div className="import-targets" role="tablist"><button type="button" className={target === 'courierSettlementLines' ? 'sales-tab active' : 'sales-tab'} onClick={() => { setTarget('courierSettlementLines'); setMapping(mappingForHeaders(headers, 'courierSettlementLines')) }}>Courier settlements</button><button type="button" className={target === 'bankTransactions' ? 'sales-tab active' : 'sales-tab'} onClick={() => { setTarget('bankTransactions'); setMapping(mappingForHeaders(headers, 'bankTransactions')) }}>Bank transactions</button></div>
        <label className="file-drop"><Upload size={19} /><span>{fileLoading ? 'Reading file…' : 'Choose an accepted file'}</span><input type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" onChange={(event) => { const file = event.target.files?.[0]; event.currentTarget.value = ''; void handleFile(file) }} /></label>

        <div className="template-actions">
          <button type="button" className="secondary-button" onClick={() => downloadStandardImportTemplate('orders')}>Order template</button>
          <button type="button" className="secondary-button" onClick={() => downloadStandardImportTemplate('courierSettlementLines')}>Courier template</button>
          <button type="button" className="secondary-button" onClick={() => downloadStandardImportTemplate('bankTransactions')}>Bank template</button>
        </div>

        {parsed && (
          <div className="import-workflow">
            {parsed.worksheetNames.length > 1 && <label>Worksheet<select value={worksheet} onChange={(event) => { const nextWorksheet = event.target.value; setWorksheet(nextWorksheet); setHeaderRow(1); const nextMatrix = parsed.worksheetMatrices[nextWorksheet] ?? []; const nextHeaders = (nextMatrix[0] ?? []).map((value, columnIndex) => String(value ?? '').trim() || `Column ${columnIndex + 1}`); setMapping(mappingForHeaders(nextHeaders, target)) }}>{parsed.worksheetNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>}
            <label>Header row<select value={headerRow} onChange={(event) => { const nextRow = Number(event.target.value); setHeaderRow(nextRow); const nextHeaders = (matrix[nextRow - 1] ?? []).map((value, columnIndex) => String(value ?? '').trim() || `Column ${columnIndex + 1}`); setMapping(mappingForHeaders(nextHeaders, target)) }}>{getHeaderRows(matrix).map((label, index) => <option value={index + 1} key={index}>{label}</option>)}</select></label>

            <div className="mapping-grid">{targetFields(target).map((field) => <label key={field.key}><span>{field.label}{field.required ? ' *' : ''}</span><select value={mapping[field.key] ?? ''} onChange={(event) => setMapping({ ...mapping, [field.key]: event.target.value })}><option value="">Do not map</option>{headers.map((header) => <option value={header} key={header}>{header}</option>)}</select></label>)}</div>

            <div className="preview-heading"><div><span className="section-kicker">ROW PREVIEW</span><strong>{preview.length} rows found</strong></div><div className="preview-counts"><span className="accepted-count">Accepted {preview.filter((row) => row.accepted).length}</span><span className="rejected-count">Rejected {preview.filter((row) => !row.accepted).length}</span></div></div>
            <div className="responsive-table"><table><thead><tr><th>Source row</th><th>Status</th><th>Details</th></tr></thead><tbody>{preview.slice(0, 50).map((row) => <tr key={row.sourceRow}><td>{row.sourceRow}</td><td>{row.accepted ? <span className="stock-status">Accepted</span> : row.duplicate ? <span className="stock-status low">Duplicate</span> : <span className="stock-status low">Rejected</span>}</td><td>{row.errors.length ? row.errors.join(' ') : row.duplicate ? 'This record already exists.' : JSON.stringify(row.values)}</td></tr>)}</tbody></table></div>
            <div className="form-actions"><button className="secondary-button" type="button" onClick={() => setParsed(null)}>Cancel</button><button className="button-primary" type="button" onClick={() => void confirmImport()} disabled={!preview.some((row) => row.accepted)}><CheckCircle2 size={14} />Confirm import</button></div>
          </div>
        )}
      </section>

      <div className="settlement-grid">
        <section className="settlement-panel"><div className="sales-section-header"><div><span className="section-kicker">ORDERS</span><h2>Orders</h2></div></div><div className="responsive-table"><table><thead><tr><th>Order</th><th>Gross</th><th>Expected net</th></tr></thead><tbody>{data.orders.map((order) => <tr key={order.id}><td><strong>{order.id}</strong></td><td>PKR {r(order.grossTotalMinor)}</td><td>PKR {r(order.expectedNetSettlementMinor)}</td></tr>)}</tbody></table></div></section>
        <section className="settlement-panel"><div className="sales-section-header"><div><span className="section-kicker">COURIER</span><h2>Settlement lines</h2></div></div><div className="responsive-table"><table><thead><tr><th>Order</th><th>Expected</th><th>Reported</th><th>Source</th></tr></thead><tbody>{data.courierSettlementLines.map((line) => <tr key={line.id}><td>{line.orderId || 'Batch'}</td><td>PKR {r(line.expectedNetMinor)}</td><td>PKR {r(line.reportedNetMinor)}</td><td>{line.sourceImportId ? 'Imported' : 'Demo'}</td></tr>)}</tbody></table></div></section>
      </div>

      <section className="settlement-panel"><div className="sales-section-header"><div><span className="section-kicker">BANK & ALLOCATION</span><h2>Bank transactions</h2></div></div><div className="responsive-table"><table><thead><tr><th>Reference</th><th>Amount</th><th>Allocated</th><th>Date</th></tr></thead><tbody>{data.bankTransactions.map((bank) => { const allocated = data.bankAllocations.filter((allocation) => allocation.bankTransactionId === bank.id).reduce((sum, allocation) => sum + allocation.allocatedMinor, 0); return <tr key={bank.id}><td><strong>{bank.bankReference}</strong></td><td>PKR {r(bank.amountMinor)}</td><td>PKR {r(allocated)}</td><td>{bank.postedAt}</td></tr> })}</tbody></table></div>
        <div className="allocation-form"><label>Bank credit<select value={allocationBankId} onChange={(event) => setAllocationBankId(event.target.value)}><option value="">Select bank credit</option>{data.bankTransactions.map((bank) => <option value={bank.id} key={bank.id}>{bank.bankReference} · PKR {r(bank.amountMinor)}</option>)}</select></label><label>Courier line<select value={allocationLineId} onChange={(event) => setAllocationLineId(event.target.value)}><option value="">Select courier line</option>{data.courierSettlementLines.map((line) => <option value={line.id} key={line.id}>{line.orderId || 'Batch'} · PKR {r(line.reportedNetMinor)}</option>)}</select></label><label>Amount (PKR)<input type="number" min="0.01" step="0.01" value={allocationAmount} onChange={(event) => setAllocationAmount(event.target.value)} /></label><button className="button-primary" type="button" onClick={async () => { try { await createBankAllocation(allocationBankId, allocationLineId, undefined, Math.round((Number(allocationAmount) || 0) * 100)); await refresh(); setStatus('Manual allocation saved.') } catch (error) { setStatus(error instanceof Error ? error.message : 'Allocation could not be saved.') } }}><RefreshCw size={14} />Allocate</button></div>
        <div className="responsive-table"><table><thead><tr><th>Bank</th><th>Courier / order</th><th>Amount</th><th>Type</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>{data.bankAllocations.map((allocation) => <tr key={allocation.id}><td>{data.bankTransactions.find((bank) => bank.id === allocation.bankTransactionId)?.bankReference || '—'}</td><td>{allocation.orderId || allocation.courierSettlementLineId || '—'}</td><td>PKR {r(allocation.allocatedMinor)}</td><td>{allocation.allocationType}</td><td>{allocation.allocationType === 'manual' && <button className="text-button" type="button" onClick={async () => { await removeBankAllocation(allocation.id); await refresh(); setStatus('Allocation removed.') }}><Trash2 size={13} />Remove</button>}</td></tr>)}</tbody></table></div>
      </section>

      <div className="settlement-grid">
        <section className="settlement-panel"><div className="sales-section-header"><div><span className="section-kicker">DISCREPANCIES</span><h2>Reconciliation issues</h2></div></div>{data.reconciliationIssues.length ? <div className="issue-list">{data.reconciliationIssues.map((issue) => <article key={issue.id} className="issue-card"><AlertTriangle size={16} /><div><strong>{issue.type.replace(/_/g, ' ')}</strong><p>{issue.explanation}</p><span>PKR {r(issue.amountMinor)} · {issue.stage.replace(/_/g, ' ')}</span></div></article>)}</div> : <p className="empty-copy">No reconciliation issues found.</p>}</section>
        <section className="settlement-panel"><div className="sales-section-header"><div><span className="section-kicker">IMPORT HISTORY</span><h2>Import batches</h2></div></div>{data.importBatches.length ? <div className="responsive-table"><table><thead><tr><th>File</th><th>Target</th><th>Rows</th><th>Status</th></tr></thead><tbody>{data.importBatches.map((batch) => <tr key={batch.id}><td>{batch.fileName}</td><td>{batch.targetStore}</td><td>{batch.acceptedRowCount}/{batch.rowCount}</td><td>{batch.status}</td></tr>)}</tbody></table></div> : <p className="empty-copy">No imports confirmed yet.</p>}</section>
      </div>
    </div>
  )
}
