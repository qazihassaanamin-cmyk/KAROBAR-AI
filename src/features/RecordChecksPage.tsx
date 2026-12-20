import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { checkBusinessRecords, type RecordCheck } from '../domain/recordChecks'
import { BUSINESS_DATA_UPDATED_EVENT, getAllBusinessData } from '../services/database'
import { tableToCsv, tableToXlsx, triggerDownload } from '../services/exportService'

export default function RecordChecksPage() {
  const [issues, setIssues] = useState<RecordCheck[] | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const refresh = async () => {
    try { setIssues(checkBusinessRecords(await getAllBusinessData())); setError('') }
    catch { setError('Could not check saved records. Try again.'); setIssues(null) }
  }
  useEffect(() => {
    const update = () => void refresh()
    update()
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT, update)
    return () => window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT, update)
  }, [])
  const rows = (issues ?? []).filter(issue => (filter === 'All' || issue.level === filter) && [issue.area, issue.record, issue.message].join(' ').toLowerCase().includes(search.toLowerCase()))
  const download = (format: 'csv' | 'xlsx') => {
    const table = { columns: ['Status', 'Area', 'Record', 'Problem'], rows: rows.map(row => ({ Status: row.level, Area: row.area, Record: row.record, Problem: row.message })), summary: 'Record checks', rowCount: rows.length }
    triggerDownload(new Blob([format === 'csv' ? tableToCsv(table) : tableToXlsx(table)], { type: format === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'karobar-record-checks.' + format)
  }
  return <div className="page-content record-check-page">
    <div className="page-heading"><div><h1>Check your records</h1><p className="page-description">Find missing records and money that does not match.</p></div><div className="form-actions"><NavLink className="secondary-button" to="/documents">Check documents</NavLink><button className="secondary-button" type="button" onClick={() => void refresh()}>Check again</button></div></div>
    {error && <p role="alert">{error}</p>}
    {issues === null ? <p role="status">Checking records…</p> : <>
      <div className="record-check-totals"><div><small>Need fixing</small><strong>{issues.filter(i => i.level === 'Fix').length}</strong></div><div><small>Need review</small><strong>{issues.filter(i => i.level === 'Review').length}</strong></div><div><small>Total alerts</small><strong>{issues.length}</strong></div></div>
      <section className="overview-panel">
        <div className="record-check-toolbar"><label>Status<select value={filter} onChange={e => setFilter(e.target.value)}><option>All</option><option>Fix</option><option>Review</option></select></label><label>Find a record<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…"/></label><button className="secondary-button" onClick={() => download('csv')}>CSV</button><button className="secondary-button" onClick={() => download('xlsx')}>Excel</button><button className="secondary-button" onClick={() => window.print()}>Print</button></div>
        {rows.length ? <div className="responsive-table"><table><thead><tr><th>Status</th><th>Area</th><th>Record</th><th>What to check</th><th>Action</th></tr></thead><tbody>{rows.map((row, i) => <tr key={i}><td><span className={row.level === 'Fix' ? 'record-fix' : 'record-review'}>{row.level}</span></td><td>{row.area}</td><td>{row.record}</td><td>{row.message}</td><td><NavLink className="text-button" to={row.path}>Open page</NavLink></td></tr>)}</tbody></table></div> : <p>{issues.length ? 'No matching alerts.' : 'No problems found by these checks.'}</p>}
        <p className="command-empty-copy">Checks saved records. Not an accounting audit.</p>
      </section>
    </>}
  </div>
}
