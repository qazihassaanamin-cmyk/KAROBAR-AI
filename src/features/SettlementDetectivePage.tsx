import { downloadTutorialSettlement } from '../data/tutorialFiles'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, RefreshCw, Trash2, Upload } from 'lucide-react'
import { getAllBusinessData } from '../services/database'
import type { CourierRateCard, ImportBatch, SharedBusinessData } from '../types/data'
import { calculateReconciliationSummary } from '../domain/settlement'
import { runMatching, DEFAULT_MATCHING_CONFIG, type MatchingConfig } from '../domain/matching'
import { calculateCourierFeeVariances, groupVariancesByCourier, summariseCourierFeeVariances } from '../domain/courierFees'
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
import {
  applyAutomaticMatches,
  correctBankAllocation,
  createBankAllocation,
  deleteCourierRateCard,
  importBankRows,
  importCourierRows,
  removeBankAllocation,
  saveCourierPartner,
  saveCourierRateCard,
} from '../services/settlementRepository'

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
        { key: 'tracking_number', label: 'Tracking number', required: false },
        { key: 'consignment_number', label: 'Consignment number', required: false },
        { key: 'settlement_reference', label: 'Settlement reference', required: false },
        { key: 'actual_courier_fee', label: 'Actual courier fee', required: false },
        { key: 'actual_return_fee', label: 'Actual return fee', required: false },
      ]
    : [
        { key: 'bank_reference', label: 'Bank reference', required: true },
        { key: 'posted_date', label: 'Posted date', required: true },
        { key: 'amount', label: 'Amount', required: true },
        { key: 'currency', label: 'Currency', required: true },
        { key: 'direction', label: 'Direction', required: true },
        { key: 'settlement_reference', label: 'Settlement reference', required: false },
      ]
}

function mappingForHeaders(headers: string[], target: ImportTarget): Record<string, string> {
  const headerToField = guessMappings(headers, target)
  const fieldToHeader: Record<string, string> = {}
  Object.entries(headerToField).forEach(([header, field]) => { fieldToHeader[field] = header })
  return fieldToHeader
}

export default function SettlementDetectivePage() {
  const [step, setStep] = useState(0)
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
  const [dateToleranceDays, setDateToleranceDays] = useState(DEFAULT_MATCHING_CONFIG.dateToleranceDays)
  const [allowAmountMatching, setAllowAmountMatching] = useState(DEFAULT_MATCHING_CONFIG.allowAmountMatching)
  const [correctionId, setCorrectionId] = useState('')
  const [correctionAmount, setCorrectionAmount] = useState('')
  const [correctionReason, setCorrectionReason] = useState('')
  const [partnerName, setPartnerName] = useState('')
  const [cardCourier, setCardCourier] = useState('')
  const [cardEffectiveDate, setCardEffectiveDate] = useState('')
  const [cardFlatShipping, setCardFlatShipping] = useState('')
  const [cardCodFlat, setCardCodFlat] = useState('')
  const [cardCodPercent, setCardCodPercent] = useState('')
  const [cardReturnFee, setCardReturnFee] = useState('')
  const [cardFuel, setCardFuel] = useState('')
  const [cardRemote, setCardRemote] = useState('')
  const [cardAdditional, setCardAdditional] = useState('')
  const [cardWeightPerKg, setCardWeightPerKg] = useState('')
  const [cardZone, setCardZone] = useState('')
  const [cardZoneRate, setCardZoneRate] = useState('')
  const [cardTaxPercent, setCardTaxPercent] = useState('')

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
            trackingNumber: stringReference(row.values.tracking_number) || undefined,
            consignmentNumber: stringReference(row.values.consignment_number) || undefined,
            settlementReference: stringReference(row.values.settlement_reference) || undefined,
            actualCourierFeeMinor: parseMinorAmount(row.values.actual_courier_fee) ?? undefined,
            actualReturnFeeMinor: parseMinorAmount(row.values.actual_return_fee) ?? undefined,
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
          settlementReference: stringReference(row.values.settlement_reference) || undefined,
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
  const matchingConfig: Partial<MatchingConfig> = { dateToleranceDays, allowAmountMatching }
  const matchResult = runMatching(data, matchingConfig)
  const feeVariances = calculateCourierFeeVariances(data)
  const feeSummary = summariseCourierFeeVariances(feeVariances)
  const feeByCourier = groupVariancesByCourier(feeVariances)
  const unmatchedBank = matchResult.unmatchedBankTransactions
  const unpaidCourierLines = matchResult.unpaidCourierLines
  const lineById = new Map(data.courierSettlementLines.map((line) => [line.id, line]))
  const bankById = new Map(data.bankTransactions.map((bank) => [bank.id, bank]))
  const discrepancyQueue = data.reconciliationIssues.filter((issue) => issue.status === 'open')

  const runAutoMatch = async () => {
    try {
      const result = await applyAutomaticMatches(matchingConfig)
      await refresh()
      setStatus(`Matching complete: ${result.applied} auto-confirmed allocation(s), ${result.skipped} skipped (ambiguous or already allocated).`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Automatic matching could not be completed.')
    }
  }

  const saveCorrection = async () => {
    if (!correctionId) { setStatus('Select an allocation to correct.'); return }
    try {
      const amount = correctionAmount.trim() ? Math.round(Number(correctionAmount) * 100) : undefined
      await correctBankAllocation(correctionId, { allocatedMinor: amount }, correctionReason)
      await refresh()
      setCorrectionId(''); setCorrectionAmount(''); setCorrectionReason('')
      setStatus('Allocation correction saved with an audit record.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The correction could not be saved.')
    }
  }

  const addPartner = async () => {
    try {
      await saveCourierPartner({ name: partnerName })
      await refresh()
      setPartnerName('')
      setStatus('Courier partner saved.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The courier partner could not be saved.')
    }
  }

  const addRateCard = async () => {
    try {
      const zoneRates: Record<string, number> = cardZone.trim() && cardZoneRate.trim() ? { [cardZone.trim()]: Math.round(Number(cardZoneRate) * 100) } : {}
      const card: Omit<CourierRateCard, 'id' | 'createdAt' | 'updatedAt'> = {
        courierName: cardCourier.trim(),
        effectiveDate: cardEffectiveDate,
        currency: 'PKR',
        flatShippingMinor: Math.round(Number(cardFlatShipping || 0) * 100),
        codFlatFeeMinor: cardCodFlat ? Math.round(Number(cardCodFlat) * 100) : undefined,
        codPercentBasisPoints: cardCodPercent ? Math.round(Number(cardCodPercent) * 100) : undefined,
        returnFlatFeeMinor: cardReturnFee ? Math.round(Number(cardReturnFee) * 100) : undefined,
        fuelSurchargeMinor: cardFuel ? Math.round(Number(cardFuel) * 100) : undefined,
        remoteAreaSurchargeMinor: cardRemote ? Math.round(Number(cardRemote) * 100) : undefined,
        additionalServiceFeeMinor: cardAdditional ? Math.round(Number(cardAdditional) * 100) : undefined,
        weightChargePerKgMinor: cardWeightPerKg ? Math.round(Number(cardWeightPerKg) * 100) : undefined,
        zoneRatesMinor: Object.keys(zoneRates).length ? zoneRates : undefined,
        taxPercentBasisPoints: cardTaxPercent ? Math.round(Number(cardTaxPercent) * 100) : undefined,
      }
      await saveCourierRateCard(card)
      await refresh()
      setCardCourier(''); setCardEffectiveDate(''); setCardFlatShipping(''); setCardCodFlat(''); setCardCodPercent(''); setCardReturnFee('')
      setCardFuel(''); setCardRemote(''); setCardAdditional(''); setCardWeightPerKg(''); setCardZone(''); setCardZoneRate(''); setCardTaxPercent('')
      setStatus('Courier rate card saved.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The rate card could not be saved.')
    }
  }

  return (
    <div className="page-content settlement-page">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" />PAYMENTS</div><h1>Settlement Detective</h1><p className="page-description">Check what couriers owe you and what reached your bank.</p></div>
        <span className="preview-badge"><span />Match payments yourself</span>
      </div>

      <section className="reconciliation-summary"><div><span>Expected payment</span><strong>PKR {r(summary.expectedMinor)}</strong></div><div><span>Courier reported paying</span><strong>PKR {r(summary.courierReportedMinor)}</strong></div><div><span>Bank received</span><strong>PKR {r(summary.bankReceivedMinor)}</strong></div><div><span>Extra courier charges</span><strong>PKR {r(summary.unexpectedCourierDeductionMinor)}</strong></div><div><span>Still due from courier</span><strong>PKR {r(summary.bankOutstandingMinor)}</strong></div><div><span>Total difference</span><strong>PKR {r(summary.totalDifferenceMinor)}</strong></div></section>

      {status && <div className="data-status sales-status" role="status"><span>{status}</span></div>}

      <nav className="workflow-nav" aria-label="Settlement workflow">{['Import data', 'Match transactions', 'Review discrepancies', 'Reports & audit', 'Courier settings'].map((label, index) => <button type="button" key={label} aria-current={step === index ? "step" : undefined}  onClick={() => setStep(index)}><span className="workflow-number">{index + 1}</span>{label}</button>)}</nav>
      <section className="import-section" hidden={step !== 0}>
        <div className="sales-section-header"><div><span className="section-kicker">STANDARD IMPORT</span><h2>Upload CSV or Excel</h2></div><span className="section-aside">.xlsx, .xls or .csv · 10 MB maximum</span></div>
        <div className="import-targets" role="tablist"><button type="button" className={target === 'courierSettlementLines' ? 'sales-tab active' : 'sales-tab'} onClick={() => { setTarget('courierSettlementLines'); setMapping(mappingForHeaders(headers, 'courierSettlementLines')) }}>Courier settlements</button><button type="button" className={target === 'bankTransactions' ? 'sales-tab active' : 'sales-tab'} onClick={() => { setTarget('bankTransactions'); setMapping(mappingForHeaders(headers, 'bankTransactions')) }}>Bank transactions</button></div>
        <label className="file-drop"><Upload size={19} /><span>{fileLoading ? 'Reading file…' : 'Choose an accepted file'}</span><input type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" onChange={(event) => { const file = event.target.files?.[0]; event.currentTarget.value = ''; void handleFile(file) }} /></label>

        <div className="template-actions">
          <button type="button" className="secondary-button" onClick={() => downloadStandardImportTemplate('orders')}>Order template</button>
          <button type="button" className="secondary-button" onClick={() => downloadStandardImportTemplate('courierSettlementLines')}>Courier template</button>
          <button type="button" className="secondary-button" onClick={() => downloadStandardImportTemplate('bankTransactions')}>Bank template</button>
        </div>

        {data.businessProfiles[0]?.id==='business-tutorial'&&<div className="template-actions"><button className="secondary-button" onClick={()=>downloadTutorialSettlement(data,'courier')}>Practice courier Excel</button><button className="secondary-button" onClick={()=>downloadTutorialSettlement(data,'bank')}>Practice bank Excel</button><span className="section-aside">Download, then import the courier file and bank file. Match the payments and find the differences.</span></div>}
        {parsed && (
          <div className="import-workflow">
            {parsed.worksheetNames.length > 1 && <label>Worksheet<select value={worksheet} onChange={(event) => { const nextWorksheet = event.target.value; setWorksheet(nextWorksheet); setHeaderRow(1); const nextMatrix = parsed.worksheetMatrices[nextWorksheet] ?? []; const nextHeaders = (nextMatrix[0] ?? []).map((value, columnIndex) => String(value ?? '').trim() || `Column ${columnIndex + 1}`); setMapping(mappingForHeaders(nextHeaders, target)) }}>{parsed.worksheetNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>}
            <label>Header row<select value={headerRow} onChange={(event) => { const nextRow = Number(event.target.value); setHeaderRow(nextRow); const nextHeaders = (matrix[nextRow - 1] ?? []).map((value, columnIndex) => String(value ?? '').trim() || `Column ${columnIndex + 1}`); setMapping(mappingForHeaders(nextHeaders, target)) }}>{getHeaderRows(matrix).map((label, index) => <option value={index + 1} key={index}>{label}</option>)}</select></label>

            <div className="mapping-grid">{targetFields(target).map((field) => <label key={field.key}><span>{field.label}{field.required ? ' *' : ''}</span><select value={mapping[field.key] ?? ''} onChange={(event) => setMapping({ ...mapping, [field.key]: event.target.value })}><option value="">Do not map</option>{headers.map((header) => <option value={header} key={header}>{header}</option>)}</select></label>)}</div>

            <div className="preview-heading"><div><span className="section-kicker">ROW PREVIEW</span><strong>{preview.length} rows found</strong></div><div className="preview-counts"><span className="accepted-count">Accepted {preview.filter((row) => row.accepted).length}</span><span className="rejected-count">Rejected {preview.filter((row) => !row.accepted).length}</span></div></div>
            <div className="responsive-table"><table><thead><tr><th>Source row</th><th>Status</th><th>Details</th></tr></thead><tbody>{preview.slice(0, 50).map((row) => <tr key={row.sourceRow}><td>{row.sourceRow}</td><td>{row.accepted ? <span className="stock-status">Accepted</span> : row.duplicate ? <span className="stock-status low">Duplicate</span> : <span className="stock-status low">Rejected</span>}</td><td>{row.errors.length ? row.errors.join(' ') : row.duplicate ? 'This record already exists.' : target === 'courierSettlementLines' ? stringReference(row.values.order_id)+' · Rs '+r(parseMinorAmount(row.values.reported_net)??0) : stringReference(row.values.bank_reference)+' · Rs '+r(parseMinorAmount(row.values.amount)??0)}</td></tr>)}</tbody></table></div>
            <div className="form-actions"><button className="secondary-button" type="button" onClick={() => setParsed(null)}>Cancel</button><button className="button-primary" type="button" onClick={() => void confirmImport()} disabled={!preview.some((row) => row.accepted)}><CheckCircle2 size={14} />Confirm import</button></div>
          </div>
        )}
      </section>

      <div className="settlement-grid" hidden={step !== 1}>
        <section className="settlement-panel"><div className="sales-section-header"><div><span className="section-kicker">ORDERS</span><h2>Orders</h2></div></div><div className="responsive-table"><table><thead><tr><th>Order</th><th>Gross</th><th>Expected after fees</th></tr></thead><tbody>{data.orders.map((order) => <tr key={order.id}><td><strong>{order.id}</strong></td><td>PKR {r(order.grossTotalMinor)}</td><td>PKR {r(order.expectedNetSettlementMinor)}</td></tr>)}</tbody></table></div></section>
        <section className="settlement-panel"><div className="sales-section-header"><div><span className="section-kicker">COURIER</span><h2>Settlement lines</h2></div></div><div className="responsive-table"><table><thead><tr><th>Order</th><th>Expected</th><th>Reported</th><th>Source</th></tr></thead><tbody>{data.courierSettlementLines.map((line) => <tr key={line.id}><td>{line.orderId || 'Batch'}</td><td>PKR {r(line.expectedNetMinor)}</td><td>PKR {r(line.reportedNetMinor)}</td><td>{line.sourceImportId ? 'Imported' : 'Entered'}</td></tr>)}</tbody></table></div></section>
      </div>

      <section className="settlement-panel" hidden={step !== 1}><div className="sales-section-header"><div><span className="section-kicker">BANK & ALLOCATION</span><h2>Bank transactions</h2></div></div><div className="responsive-table"><table><thead><tr><th>Reference</th><th>Amount</th><th>Allocated</th><th>Date</th></tr></thead><tbody>{data.bankTransactions.map((bank) => { const allocated = data.bankAllocations.filter((allocation) => allocation.bankTransactionId === bank.id).reduce((sum, allocation) => sum + allocation.allocatedMinor, 0); return <tr key={bank.id}><td><strong>{bank.bankReference}</strong></td><td>PKR {r(bank.amountMinor)}</td><td>PKR {r(allocated)}</td><td>{bank.postedAt}</td></tr> })}</tbody></table></div>
        <div className="allocation-form"><label>Bank payment<select value={allocationBankId} onChange={(event) => setAllocationBankId(event.target.value)}><option value="">Select payment</option>{data.bankTransactions.map((bank) => <option value={bank.id} key={bank.id}>{bank.bankReference} · PKR {r(bank.amountMinor)}</option>)}</select></label><label>Courier record<select value={allocationLineId} onChange={(event) => setAllocationLineId(event.target.value)}><option value="">Select courier record</option>{data.courierSettlementLines.map((line) => <option value={line.id} key={line.id}>{line.orderId || 'Batch'} · PKR {r(line.reportedNetMinor)}</option>)}</select></label><label>Amount (PKR)<input type="number" min="0.01" step="0.01" value={allocationAmount} onChange={(event) => setAllocationAmount(event.target.value)} /></label><button className="button-primary" type="button" onClick={async () => { try { await createBankAllocation(allocationBankId, allocationLineId, undefined, Math.round((Number(allocationAmount) || 0) * 100)); await refresh(); setStatus('Manual allocation saved.') } catch (error) { setStatus(error instanceof Error ? error.message : 'Allocation could not be saved.') } }}><RefreshCw size={14} />Match payment</button></div>
        <div className="responsive-table"><table><thead><tr><th>Bank</th><th>Courier / order</th><th>Amount</th><th>Type</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>{data.bankAllocations.map((allocation) => <tr key={allocation.id}><td>{data.bankTransactions.find((bank) => bank.id === allocation.bankTransactionId)?.bankReference || '—'}</td><td>{allocation.orderId || allocation.courierSettlementLineId || '—'}</td><td>PKR {r(allocation.allocatedMinor)}</td><td>{allocation.allocationType}</td><td>{allocation.allocationType === 'manual' && <button className="text-button" type="button" onClick={async () => { await removeBankAllocation(allocation.id); await refresh(); setStatus('Allocation removed.') }}><Trash2 size={13} />Remove</button>}</td></tr>)}</tbody></table></div>
      </section>

      <div className="settlement-grid" hidden={step !== 2 && step !== 3}>
        <section className="settlement-panel" hidden={step !== 2}><div className="sales-section-header"><div><span className="section-kicker">DISCREPANCIES</span><h2>Reconciliation issues</h2></div></div>{data.reconciliationIssues.length ? <div className="issue-list">{data.reconciliationIssues.map((issue) => <article key={issue.id} className="issue-card"><AlertTriangle size={16} /><div><strong>{issue.type.replace(/_/g, ' ')}</strong><p>{issue.explanation}</p><span>PKR {r(issue.amountMinor)} · {issue.stage.replace(/_/g, ' ')}</span></div></article>)}</div> : <p className="empty-copy">No reconciliation issues found.</p>}</section>
        <section className="settlement-panel" hidden={step !== 3}><div className="sales-section-header"><div><span className="section-kicker">IMPORT HISTORY</span><h2>Uploaded files</h2></div></div>{data.importBatches.length ? <div className="responsive-table"><table><thead><tr><th>File</th><th>Target</th><th>Rows</th><th>Status</th></tr></thead><tbody>{data.importBatches.map((batch) => <tr key={batch.id}><td>{batch.fileName}</td><td>{batch.targetStore}</td><td>{batch.acceptedRowCount}/{batch.rowCount}</td><td>{batch.status}</td></tr>)}</tbody></table></div> : <p className="empty-copy">No imports confirmed yet.</p>}</section>
      </div>

      <section className="settlement-panel" id="reconciliation-reports" hidden={step !== 3}>
        <div className="sales-section-header"><div><span className="section-kicker">REPORTS</span><h2>Reconciliation &amp; courier reports</h2></div><span className="section-aside"></span></div>
        <div className="settlement-grid">
          <div>
            <h3 className="subsection-title">Discrepancy queue ({discrepancyQueue.length})</h3>
            {discrepancyQueue.length ? <div className="responsive-table"><table><thead><tr><th>Type</th><th>Order</th><th>Amount</th><th>Explanation</th></tr></thead><tbody>{discrepancyQueue.map((issue) => <tr key={issue.id}><td>{issue.type.replace(/_/g, ' ')}</td><td>{issue.orderId ?? '—'}</td><td>PKR {r(issue.amountMinor)}</td><td>{issue.explanation}</td></tr>)}</tbody></table></div> : <p className="empty-copy">No open discrepancies.</p>}
            <h3 className="subsection-title">Unpaid settlement list ({unpaidCourierLines.length})</h3>
            {unpaidCourierLines.length ? <div className="responsive-table"><table><thead><tr><th>Order</th><th>Courier</th><th>Unpaid</th></tr></thead><tbody>{unpaidCourierLines.map((entry) => { const line = lineById.get(entry.courierSettlementLineId); return <tr key={entry.courierSettlementLineId}><td>{line?.orderId ?? entry.courierSettlementLineId}</td><td>{line?.courierName ?? '—'}</td><td>PKR {r(entry.remainingMinor)}</td></tr> })}</tbody></table></div> : <p className="empty-copy">No unpaid courier settlement lines.</p>}
          </div>
          <div>
            <h3 className="subsection-title">Unmatched bank credits ({unmatchedBank.length})</h3>
            {unmatchedBank.length ? <div className="responsive-table"><table><thead><tr><th>Bank reference</th><th>Not matched</th></tr></thead><tbody>{unmatchedBank.map((entry) => <tr key={entry.bankTransactionId}><td>{bankById.get(entry.bankTransactionId)?.bankReference ?? entry.bankTransactionId}</td><td>PKR {r(entry.remainingMinor)}</td></tr>)}</tbody></table></div> : <p className="empty-copy">All bank credits are allocated.</p>}
            <h3 className="subsection-title">Return fee report</h3>
            {feeVariances.some((entry) => entry.returnVarianceMinor !== null || entry.returnFeeExpectedMinor) ? <div className="responsive-table"><table><thead><tr><th>Order</th><th>Expected return fee</th><th>Actual return fee</th><th>Difference</th></tr></thead><tbody>{feeVariances.filter((entry) => entry.returnVarianceMinor !== null || entry.returnFeeExpectedMinor).map((entry) => <tr key={entry.orderId}><td>{entry.orderId}</td><td>{entry.returnFeeExpectedMinor === null ? '—' : `PKR ${r(entry.returnFeeExpectedMinor)}`}</td><td>{entry.returnFeeActualMinor === null ? '—' : `PKR ${r(entry.returnFeeActualMinor)}`}</td><td>{entry.returnVarianceMinor === null ? '—' : `PKR ${r(entry.returnVarianceMinor)}`}</td></tr>)}</tbody></table></div> : <p className="empty-copy">No return charges recorded yet.</p>}
            <h3 className="subsection-title">Orders missing a courier record ({matchResult.ordersMissingCourierRecord.length})</h3>
            {matchResult.ordersMissingCourierRecord.length ? <div className="responsive-table"><table><thead><tr><th>Order</th><th>Expected after fees</th></tr></thead><tbody>{matchResult.ordersMissingCourierRecord.map((orderId) => { const order = data.orders.find((item) => item.id === orderId); return <tr key={orderId}><td>{orderId}</td><td>{order ? `PKR ${r(order.expectedNetSettlementMinor)}` : '—'}</td></tr> })}</tbody></table></div> : <p className="empty-copy">Every dispatched order has a courier record.</p>}
          </div>
        </div>
      </section>

      <section className="settlement-panel" id="automated-matching" hidden={step !== 1}>
        <div className="sales-section-header"><div><span className="section-kicker">AUTOMATED MATCHING</span><h2>Automatic matching</h2></div><span className="section-aside">Review matches before saving</span></div>
        <div className="allocation-form">
          <label>Allowed date difference (days)<input type="number" min="0" max="60" value={dateToleranceDays} onChange={(event) => setDateToleranceDays(Math.max(0, Number(event.target.value) || 0))} /></label>
          <label className="checkbox-label"><input type="checkbox" checked={allowAmountMatching} onChange={(event) => setAllowAmountMatching(event.target.checked)} /> Allow amount-based candidates (review only)</label>
          <button className="button-primary" type="button" onClick={() => void runAutoMatch()}><RefreshCw size={14} />Run automatic matching</button>
        </div>
        <p className="empty-copy">Matching rules run in priority order: exact order ID → tracking number → consignment number → settlement reference. Only unique identifier matches are auto-confirmed; amount-based candidates are shown for manual review. Running matching again never duplicates or over-allocates an existing allocation.</p>
        <div className="settlement-grid">
          <div className="responsive-table"><table><thead><tr><th>Summary</th><th>Count / amount</th></tr></thead><tbody>
            <tr><td>Auto-confirmed order matches</td><td>{matchResult.orderMatches.filter((match) => match.confidence === 'auto_confirmed').length}</td></tr>
            <tr><td>Bank matches proposed (auto + review)</td><td>{matchResult.bankMatches.length}</td></tr>
            <tr><td>Review queue items</td><td>{matchResult.reviewQueue.length}</td></tr>
            <tr><td>Orders missing a courier record</td><td>{matchResult.ordersMissingCourierRecord.length}</td></tr>
            <tr><td>Unmatched courier lines</td><td>{matchResult.unmatchedCourierLines.length}</td></tr>
            <tr><td>Bank credits with unallocated balance</td><td>{unmatchedBank.length} · PKR {r(unmatchedBank.reduce((sum, item) => sum + item.remainingMinor, 0))}</td></tr>
            <tr><td>Courier lines still unpaid at bank stage</td><td>{unpaidCourierLines.length} · PKR {r(unpaidCourierLines.reduce((sum, item) => sum + item.remainingMinor, 0))}</td></tr>
          </tbody></table></div>
          <div>
            <h3 className="subsection-title">Payments to check yourself</h3>
            {matchResult.reviewQueue.length ? <div className="issue-list">{matchResult.reviewQueue.map((candidate) => (
              <article key={`${candidate.kind}-${candidate.id}`} className="issue-card">
                <AlertTriangle size={15} />
                <div>
                  <strong>{candidate.kind.replace(/_/g, ' ')} · {candidate.id}</strong>
                  <p>{candidate.explanation}</p>
                  <span>PKR {r(candidate.amountMinor)} · candidates: {candidate.candidates.length ? candidate.candidates.map((entry) => `${entry.id} (${entry.score})`).join(', ') : 'none'}</span>
                </div>
              </article>
            ))}</div> : <p className="empty-copy">No uncertain matches need checking.</p>}
            <h3 className="subsection-title">Orders matched automatically</h3>
            {matchResult.orderMatches.length ? <div className="responsive-table"><table><thead><tr><th>Courier record</th><th>Order</th><th>Rule</th><th>Confidence</th><th>Explanation</th></tr></thead><tbody>{matchResult.orderMatches.map((match) => (
              <tr key={`${match.courierSettlementLineId}-${match.orderId}`}><td>{match.courierSettlementLineId}</td><td>{match.orderId}</td><td>{match.rule}</td><td>{match.confidence}</td><td>{match.explanation}</td></tr>
            ))}</tbody></table></div> : <p className="empty-copy">No order matches yet.</p>}
          </div>
        </div>
      </section>

      <section className="settlement-panel" id="allocation-corrections" hidden={step !== 2}>
        <div className="sales-section-header"><div><span className="section-kicker">CORRECTIONS &amp; AUDIT</span><h2>Correct a payment match (give a reason)</h2></div></div>
        <div className="allocation-form">
          <label>Allocation<select value={correctionId} onChange={(event) => setCorrectionId(event.target.value)}><option value="">Select allocation</option>{data.bankAllocations.map((allocation) => <option key={allocation.id} value={allocation.id}>{allocation.id.slice(0, 16)} · {bankById.get(allocation.bankTransactionId)?.bankReference ?? allocation.bankTransactionId} → {allocation.orderId ?? allocation.courierSettlementLineId ?? '—'} · PKR {r(allocation.allocatedMinor)}</option>)}</select></label>
          <label>New amount (PKR)<input type="number" min="0.01" step="0.01" value={correctionAmount} onChange={(event) => setCorrectionAmount(event.target.value)} /></label>
          <label>Reason<input type="text" value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} placeholder="Why is this being corrected?" /></label>
          <button className="button-primary" type="button" onClick={() => void saveCorrection()} disabled={!correctionId || !correctionReason.trim()}>Save correction</button>
        </div>
        {data.matchAuditLog.length ? <div className="responsive-table"><table><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Rule</th><th>Reason</th></tr></thead><tbody>{[...data.matchAuditLog].reverse().slice(0, 25).map((entry) => <tr key={entry.id}><td>{entry.createdAt.slice(0, 19).replace('T', ' ')}</td><td>{entry.actor}</td><td>{entry.action}</td><td>{entry.rule ?? '—'}</td><td>{entry.reason ?? '—'}</td></tr>)}</tbody></table></div> : <p className="empty-copy">No matching or correction audit entries yet.</p>}
      </section>

      <section className="settlement-panel" id="courier-fee-variance" hidden={step !== 3}>
        <div className="sales-section-header"><div><span className="section-kicker">COURIER FEES</span><h2>Courier fee &amp; return variance</h2></div><span className="section-aside">Expected vs actual</span></div>
        <p className="empty-copy">Expected fees come from rate cards that apply on the order date. If no rate card exists, the expected fee is shown as unavailable — never as zero.</p>
        <div className="reconciliation-summary">
          <div><span>Expected fees</span><strong>{feeSummary.totalExpectedFeeMinor === null ? 'Unavailable' : `PKR ${r(feeSummary.totalExpectedFeeMinor)}`}</strong></div>
          <div><span>Actual fees recorded</span><strong>{feeSummary.totalActualFeeMinor === null ? 'Incomplete' : `PKR ${r(feeSummary.totalActualFeeMinor)}`}</strong></div>
          <div><span>Total variance</span><strong>{feeSummary.totalVarianceMinor === null ? 'Unavailable' : `PKR ${r(feeSummary.totalVarianceMinor)}`}</strong></div>
          <div><span>Orders missing rate card</span><strong>{feeSummary.ordersWithMissingRateCard}</strong></div>
          <div><span>Orders missing actual fee</span><strong>{feeSummary.ordersWithUnavailableActualFee}</strong></div>
        </div>
        {feeVariances.length ? <div className="responsive-table"><table><thead><tr><th>Order</th><th>Courier</th><th>Expected</th><th>Actual</th><th>Difference</th><th>Return variance</th><th>Explanation</th></tr></thead><tbody>{feeVariances.map((entry) => (
          <tr key={entry.orderId}><td>{entry.orderId}</td><td>{entry.courierName}</td><td>{entry.expectedFeeMinor === null ? 'Unavailable' : `PKR ${r(entry.expectedFeeMinor)}`}</td><td>{entry.actualFeeMinor === null ? 'Not recorded' : `PKR ${r(entry.actualFeeMinor)}`}</td><td>{entry.differenceMinor === null ? '—' : `PKR ${r(entry.differenceMinor)}${entry.differencePercent !== null ? ` (${entry.differencePercent.toFixed(1)}%)` : ''}`}</td><td>{entry.returnVarianceMinor === null ? '—' : `PKR ${r(entry.returnVarianceMinor)}`}</td><td>{entry.explanation}</td></tr>
        ))}</tbody></table></div> : <p className="empty-copy">No orders yet — add orders and rate cards to see variance.</p>}
        {feeByCourier.length > 0 && <>
          <h3 className="subsection-title">By courier partner</h3>
          <div className="responsive-table"><table><thead><tr><th>Courier</th><th>Orders</th><th>Expected</th><th>Actual</th><th>Difference</th></tr></thead><tbody>{feeByCourier.map((group) => <tr key={group.courierName}><td>{group.courierName}</td><td>{group.orderCount}</td><td>{group.expectedMinor === null ? 'Unavailable' : `PKR ${r(group.expectedMinor)}`}</td><td>{group.actualMinor === null ? 'Incomplete' : `PKR ${r(group.actualMinor)}`}</td><td>{group.varianceMinor === null ? 'Unavailable' : `PKR ${r(group.varianceMinor)}`}</td></tr>)}</tbody></table></div>
        </>}
      </section>

      <section className="settlement-panel" id="courier-rate-cards" hidden={step !== 4}>
        <div className="sales-section-header"><div><span className="section-kicker">COURIER PARTNERS &amp; RATE CARDS</span><h2>Configure courier charges</h2></div><span className="section-aside">Enter your own agreed rates</span></div>
        <div className="allocation-form">
          <label>Courier partner<input type="text" value={partnerName} onChange={(event) => setPartnerName(event.target.value)} placeholder="e.g. Courier partner name" /></label>
          <button className="secondary-button" type="button" onClick={() => void addPartner()} disabled={!partnerName.trim()}>Add courier partner</button>
        </div>
        {data.courierPartners.length > 0 && <div className="data-count-row">{data.courierPartners.map((partner) => <span key={partner.id}><strong>{partner.name}</strong></span>)}</div>}
        <div className="allocation-form">
          <label>Courier name<input type="text" value={cardCourier} onChange={(event) => setCardCourier(event.target.value)} placeholder="Courier name" /></label>
          <label>Effective date<input type="date" value={cardEffectiveDate} onChange={(event) => setCardEffectiveDate(event.target.value)} /></label>
          <label>Flat shipping (PKR)<input type="number" min="0" step="0.01" value={cardFlatShipping} onChange={(event) => setCardFlatShipping(event.target.value)} /></label>
          <label>COD flat (PKR)<input type="number" min="0" step="0.01" value={cardCodFlat} onChange={(event) => setCardCodFlat(event.target.value)} /></label>
          <label>COD percent (%)<input type="number" min="0" step="0.01" value={cardCodPercent} onChange={(event) => setCardCodPercent(event.target.value)} /></label>
          <label>Return fee (PKR)<input type="number" min="0" step="0.01" value={cardReturnFee} onChange={(event) => setCardReturnFee(event.target.value)} /></label>
          <label>Fuel surcharge (PKR)<input type="number" min="0" step="0.01" value={cardFuel} onChange={(event) => setCardFuel(event.target.value)} /></label>
          <label>Remote surcharge (PKR)<input type="number" min="0" step="0.01" value={cardRemote} onChange={(event) => setCardRemote(event.target.value)} /></label>
          <label>Additional fee (PKR)<input type="number" min="0" step="0.01" value={cardAdditional} onChange={(event) => setCardAdditional(event.target.value)} /></label>
          <label>Per-kg rate (PKR)<input type="number" min="0" step="0.01" value={cardWeightPerKg} onChange={(event) => setCardWeightPerKg(event.target.value)} /></label>
          <label>Zone name<input type="text" value={cardZone} onChange={(event) => setCardZone(event.target.value)} /></label>
          <label>Zone charge (PKR)<input type="number" min="0" step="0.01" value={cardZoneRate} onChange={(event) => setCardZoneRate(event.target.value)} /></label>
          <label>Tax (%)<input type="number" min="0" step="0.01" value={cardTaxPercent} onChange={(event) => setCardTaxPercent(event.target.value)} /></label>
          <button className="button-primary" type="button" onClick={() => void addRateCard()} disabled={!cardCourier.trim() || !cardEffectiveDate}>Save rate card</button>
        </div>
        {data.courierRateCards.length ? <div className="responsive-table"><table><thead><tr><th>Courier</th><th>Effective</th><th>Flat</th><th>COD</th><th>Return</th><th>Tax</th><th></th></tr></thead><tbody>{data.courierRateCards.map((card) => (
          <tr key={card.id}><td>{card.courierName}</td><td>{card.effectiveDate}</td><td>PKR {r(card.flatShippingMinor)}</td><td>{card.codFlatFeeMinor ? `PKR ${r(card.codFlatFeeMinor)}` : ''}{card.codPercentBasisPoints ? ` ${(card.codPercentBasisPoints / 100).toFixed(2)}%` : ''}</td><td>{card.returnFlatFeeMinor ? `PKR ${r(card.returnFlatFeeMinor)}` : '—'}</td><td>{card.taxPercentBasisPoints ? `${(card.taxPercentBasisPoints / 100).toFixed(2)}%` : '—'}</td><td><button className="text-button" type="button" onClick={async () => { await deleteCourierRateCard(card.id); await refresh(); setStatus('Rate card removed.') }}><Trash2 size={13} />Remove</button></td></tr>
        ))}</tbody></table></div> : <p className="empty-copy">No rate cards yet. Add one to calculate expected courier fees.</p>}
      </section>
    </div>
  )
}

