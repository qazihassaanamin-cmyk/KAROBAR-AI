import { useEffect, useMemo, useState } from 'react'
import { calculateShopAnalytics, type CustomerRfmRow } from '../domain/shopAnalytics'
import { getAllBusinessData, BUSINESS_DATA_UPDATED_EVENT } from '../services/database'
import { tableToCsv, triggerDownload } from '../services/exportService'
import type { SharedBusinessData } from '../types/data'

const groups = [
  { id: 'all', label: 'All buyers' },
  { id: 'loyal', label: 'Regular buyers' },
  { id: 'new', label: 'New buyers' },
  { id: 'lost', label: 'Buyers to win back' },
] as const
type Group = typeof groups[number]['id']
const matches = (row: CustomerRfmRow, group: Group) => group === 'all' || (group === 'loyal' && ['loyal', 'champions_vip'].includes(row.segment)) || (group === 'new' && ['new', 'potential_loyalist'].includes(row.segment)) || (group === 'lost' && ['at_risk', 'dormant'].includes(row.segment))
const rupees = (minor: number) => 'Rs ' + (minor / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 })

export default function CustomerMarketingPage() {
  const [data, setData] = useState<SharedBusinessData | null>(null)
  const [error, setError] = useState('')
  const [group, setGroup] = useState<Group>('all')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    const refresh = () => { void getAllBusinessData().then(setData).catch(() => setError('Could not open customer records.')) }
    refresh()
    window.addEventListener(BUSINESS_DATA_UPDATED_EVENT, refresh)
    return () => window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT, refresh)
  }, [])
  const report = useMemo(() => {
    if (!data) return { rows: [], error: '' }
    try { return { rows: calculateShopAnalytics(data, { preset: '90d' }).rfm.rows, error: '' } }
    catch { return { rows: [], error: 'Could not calculate buyer groups.' } }
  }, [data])
  const rows = report.rows.filter(row => matches(row, group) && [row.displayName, row.phone ?? ''].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const name = data?.businessProfiles[0]?.name || 'our shop'
  const prepare = (row: CustomerRfmRow) => {
    const firstName = row.displayName.split(' ')[0]
    const message = matches(row, 'lost') ? 'We would love to welcome you back.' : matches(row, 'loyal') ? 'Thank you for shopping with us again.' : 'Thank you for visiting our shop.'
    setDraft(`Hello ${firstName}, ${message} Let us know if we can help. — ${name}`)
    setNotice('')
  }
  const exportList = () => {
    const table = { columns: ['Customer', 'Phone', 'Group', 'Last purchase', '90-day sales (PKR)'], rows: rows.map(row => ({ Customer: row.displayName, Phone: row.phone ?? '', Group: row.segmentLabel, 'Last purchase': row.lastOrderDate ?? '', '90-day sales (PKR)': row.netSpendInPeriodMinor / 100 })), summary: 'Customer list', rowCount: rows.length }
    triggerDownload(new Blob([tableToCsv(table)], { type: 'text/csv' }), 'karobar-customer-list.csv')
  }
  return <div className="page-content marketing-page">
    <div className="page-heading"><div><h1>Customer outreach</h1><p className="page-description">See who buys from you and prepare a friendly message.</p></div><button className="secondary-button" type="button" onClick={exportList} disabled={!rows.length}>Export list</button></div>
    {(error || report.error) && <p role="alert">{error || report.error}</p>}
    {!data ? <p role="status">Loading buyers…</p> : <>
      <div className="start-options">{groups.map(item => <button key={item.id} className={`data-action ${group === item.id ? 'marketing-selected' : ''}`} type="button" aria-pressed={group === item.id} onClick={() => setGroup(item.id)}><span><strong>{item.label}</strong><small>{report.rows.filter(row => matches(row, item.id)).length} buyers</small></span></button>)}</div>
      <section className="overview-panel"><div className="record-check-toolbar"><label>Find buyer<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or phone"/></label></div>
        {rows.length ? <div className="responsive-table"><table><thead><tr><th>Buyer</th><th>Group</th><th>Last purchase</th><th>Sales (90 days)</th><th>Action</th></tr></thead><tbody>{rows.map(row => <tr key={row.customerId}><td>{row.displayName}</td><td>{row.segmentLabel}</td><td>{row.lastOrderDate ?? 'No sale yet'}</td><td>{rupees(row.netSpendInPeriodMinor)}</td><td><button className="secondary-button" type="button" onClick={() => prepare(row)}>Write message</button></td></tr>)}</tbody></table></div> : <p>No buyers found.</p>}
      </section>
      <section className="overview-panel marketing-draft"><h2>Message draft</h2><label>Message<textarea rows={4} value={draft} onChange={e => setDraft(e.target.value)} placeholder="Choose a buyer or write your message."/></label><div className="tutorial-actions"><button className="button-primary" type="button" disabled={!draft.trim()} onClick={() => void navigator.clipboard.writeText(draft).then(() => setNotice('Message copied.')).catch(() => setNotice('Could not copy. Select and copy the text.'))}>Copy message</button><button className="secondary-button" type="button" onClick={() => window.dispatchEvent(new CustomEvent('karobar:open-assistant', { detail: { question: 'Write a short, friendly customer outreach message in simple English. Do not invent a discount or offer.' } }))}>Ask AI for ideas</button></div><p className="command-empty-copy">Nothing is sent automatically. Contact only buyers who agreed to receive messages.</p>{notice && <p role="status">{notice}</p>}</section>
    </>}
  </div>
}
