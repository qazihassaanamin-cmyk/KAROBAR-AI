import { isGuidedDemo, loadDemoAccounts } from '../data/demoReady'
import { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { accountName, accounts, accountingReport, postedAccounting } from '../domain/accounting'
import { postJournal, postSourceJournals, reverseJournal } from '../services/accountingRepository'
import { getAllBusinessData, BUSINESS_DATA_UPDATED_EVENT } from '../services/database'
import { tableToCsv, tableToXlsx, triggerDownload } from '../services/exportService'
import type { SharedBusinessData } from '../types/data'

const today = () => new Date().toISOString().slice(0,10)
const money = (n:number) => 'Rs ' + (n/100).toLocaleString('en-PK',{minimumFractionDigits:2,maximumFractionDigits:2})
const tabs = ['Review records','Journal','Trial balance','General ledger','Profit & loss','Balance sheet','Accounts'] as const
type Tab=typeof tabs[number]
type DraftLine={account:string; debit:string; credit:string}
const newLine=():DraftLine=>({account:'',debit:'',credit:''})
const minor=(value:string)=> value.trim() ? Math.round(Number(value)*100) : 0
export default function AccountingPage(){
  const [data,setData]=useState<SharedBusinessData|null>(null)
  const [tab,setTab]=useState<Tab>('Review records')
  const [page,setPage]=useState(0)
  const [status,setStatus]=useState('')
  const [busy,setBusy]=useState(false)
  const [selected,setSelected]=useState<string[]>([])
  const [search,setSearch]=useState('')
  const [ledgerAccount,setLedgerAccount]=useState('1000')
  const [through,setThrough]=useState(today())
  const [from,setFrom]=useState('')
  const [showForm,setShowForm]=useState(false)
  const [date,setDate]=useState(today())
  const [description,setDescription]=useState('')
  const [reference,setReference]=useState('')
  const [lines,setLines]=useState<DraftLine[]>([newLine(),newLine()])
  const [reverseId,setReverseId]=useState('')
  const [reverseDate,setReverseDate]=useState(today())
  const [reason,setReason]=useState('')
  const refresh=async()=>{try{setData(await getAllBusinessData())}catch{setStatus('Could not load accounting records.')}}
  useEffect(()=>{const update=()=>void refresh();update();window.addEventListener(BUSINESS_DATA_UPDATED_EVENT,update);return()=>window.removeEventListener(BUSINESS_DATA_UPDATED_EVENT,update)},[])
  const state=useMemo(()=>data?postedAccounting(data):null,[data])
  const report=useMemo(()=>accountingReport(state?.entries??[],through,from),[state,through,from])
  const run=async(action:()=>Promise<unknown>,message:string)=>{
    if(busy)return false
    setBusy(true);setStatus('')
    try{await action();await refresh();setStatus(message);return true}
    catch(e){setStatus(e instanceof Error?e.message:'Could not save record.');return false}
    finally{setBusy(false)}
  }
  const filtered=(state?.pending??[]).filter(c=>[c.sourceKey,c.description].join(' ').toLowerCase().includes(search.toLowerCase()))
  const journal=(state?.entries??[]).filter(e=>e.date<=through&&(!from||e.date>=from)&&[e.description,e.sourceKey??'',e.id].join(' ').toLowerCase().includes(search.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt))
  const pageSize=12
  const rows=tab==='Review records'?filtered.length:tab==='Journal'?journal.length:0
  const currentPage=Math.min(page,Math.max(0,Math.ceil(rows/pageSize)-1))
  const visibleFiltered=filtered.slice(currentPage*pageSize,(currentPage+1)*pageSize)
  const pageRowClass=(i:number)=>i<currentPage*pageSize||i>=(currentPage+1)*pageSize?'account-page-hidden':undefined
  const pager=rows>pageSize?<div className="account-page-pager"><button className="secondary-button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous</button><span>{currentPage*pageSize+1}–{Math.min(rows,(currentPage+1)*pageSize)} of {rows}</span><button className="secondary-button" disabled={(currentPage+1)*pageSize>=rows} onClick={()=>setPage(currentPage+1)}>Next</button></div>:null
  const updateLine=(i:number,patch:Partial<DraftLine>)=>setLines(current=>current.map((l,j)=>i===j?{...l,...patch}:l))
  const draftDebits=lines.reduce((s,l)=>s+minor(l.debit),0),draftCredits=lines.reduce((s,l)=>s+minor(l.credit),0)
  const accountOpening=report.balances.find(b=>b.code===ledgerAccount)?.opening??0
  const accountRows=journal.filter(e=>e.lines.some(l=>l.account===ledgerAccount)).slice().sort((a,b)=>a.date.localeCompare(b.date)||a.createdAt.localeCompare(b.createdAt)).map(e=>({e,debit:e.lines.filter(l=>l.account===ledgerAccount).reduce((s,l)=>s+l.debitMinor,0),credit:e.lines.filter(l=>l.account===ledgerAccount).reduce((s,l)=>s+l.creditMinor,0)}))
  const download=(format:'csv'|'xlsx')=>{
    let columns:string[],rows:Record<string,string|number|null>[]
    if(tab==='Journal'){columns=['Date','Journal','Source','Description','Account','Debit (PKR)','Credit (PKR)'];rows=journal.flatMap(e=>e.lines.map(l=>({'Date':e.date,Journal:e.id,Source:e.sourceKey??e.reversalOf??'',Description:e.description,Account:accountName(l.account),'Debit (PKR)':l.debitMinor/100,'Credit (PKR)':l.creditMinor/100})))}
    else if(tab==='General ledger'){columns=['Date','Description','Debit (PKR)','Credit (PKR)','Balance (PKR)'];rows=accountRows.map((r,i)=>({Date:r.e.date,Description:r.e.description,'Debit (PKR)':r.debit/100,'Credit (PKR)':r.credit/100,'Balance (PKR)':(accountOpening+accountRows.slice(0,i+1).reduce((sum,x)=>sum+x.debit-x.credit,0))/100}))}
    else if(tab==='Profit & loss'||tab==='Balance sheet'){columns=['Account','Amount (PKR)'];rows=(tab==='Profit & loss'?[{Account:'Income','Amount (PKR)':report.revenue/100},{Account:'Expenses','Amount (PKR)':report.expenses/100},{Account:'Profit / loss','Amount (PKR)':report.profit/100}]:[{Account:'Assets','Amount (PKR)':report.assets/100},{Account:'Liabilities','Amount (PKR)':report.liabilities/100},{Account:'Equity including profit','Amount (PKR)':report.equity/100}])}
    else{columns=['Code','Account','Debit (PKR)','Credit (PKR)'];rows=report.balances.map(b=>({Code:b.code,Account:b.name,'Debit (PKR)':Math.max(b.balance,0)/100,'Credit (PKR)':Math.max(-b.balance,0)/100}))}
    const table={columns,rows,summary:tab,rowCount:rows.length}
    triggerDownload(new Blob([format==='csv'?tableToCsv(table):tableToXlsx(table)],{type:format==='csv'?'text/csv':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'karobar-accounting-'+tab.toLowerCase().replace(/[^a-z]+/g,'-')+'.'+format)
  }
  if(!data||!state)return <div className="page-content"><h1>Accounting</h1><p role="status">{status||'Loading accounts…'}</p></div>
  return <div className="page-content accounting-page">
    <div className="page-heading"><div><h1>Accounting</h1><p className="page-description">Record money in and out. See what your business owns, owes and earns.</p></div><button className="button-primary" type="button" disabled={!data.businessProfiles.length} onClick={()=>{setTab('Journal');setShowForm(true)}}>+ New journal</button></div>
    {!data.businessProfiles.length&&<p><NavLink to="/">Create your business first.</NavLink></p>}
    <div className="account-metrics"><div><small>Sales income</small><strong>{money(report.revenue)}</strong></div><div><small>Profit / loss</small><strong>{money(report.profit)}</strong></div><div><small>Assets</small><strong>{money(report.assets)}</strong></div><div><small>Money owed</small><strong>{money(report.liabilities)}</strong></div></div>{isGuidedDemo(data)&&!state.entries.length&&<button className="button-primary" disabled={busy} onClick={()=>void run(()=>loadDemoAccounts(),'Demo accounts ready.').then(ok=>{if(ok)setTab('Profit & loss')})}>Load demo accounts</button>}<div className="record-check-totals"><div><small>Ready to review</small><strong>{state.pending.length}</strong></div><div><small>Need more details</small><strong>{state.review.length}</strong></div><div><small>Posted journals</small><strong>{state.entries.length}</strong></div><div><small>Trial balance</small><strong>{report.debitTotal===report.creditTotal?'Balanced':'Check'}</strong></div></div>
    <nav className="accounting-tabs" aria-label="Accounting views">{tabs.map(t=><button key={t} type="button" className={tab===t?'active':''} aria-pressed={tab===t} onClick={()=>{setTab(t);setSearch('');setPage(0)}}>{t}</button>)}</nav>
    {status&&<div className="data-status" role="status">{status}</div>}
    {tab==='Review records'&&<section className="overview-panel"><h2>Review before posting</h2><p className="page-description">Check amounts and accounts, then post selected records. This does not change shop records.</p>
      <div className="record-check-toolbar"><label>Find record<input value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} placeholder="Search"/></label>
        <button className="secondary-button" onClick={()=>setSelected(visibleFiltered.map(c=>c.sourceKey))}>Select shown</button><button className="secondary-button" onClick={()=>setSelected(filtered.map(c=>c.sourceKey))}>Select all</button>
        <button className="secondary-button" onClick={()=>setSelected([])}>Clear</button>
        <button className="button-primary" disabled={busy||!selected.length} onClick={()=>void run(()=>postSourceJournals(state.pending.filter(c=>selected.includes(c.sourceKey)).map(c=>({sourceKey:c.sourceKey,sourceFingerprint:c.sourceFingerprint}))), 'Selected journals posted.').then(ok=>{if(ok)setSelected([])})}>Post selected ({selected.length})</button>
      </div>
      {filtered.length?<div className="responsive-table"><table><thead><tr><th>Select</th><th>Date</th><th>Record</th><th>Debit</th><th>Credit</th></tr></thead><tbody>{filtered.map((c,i)=><tr key={c.sourceKey} className={pageRowClass(i)}><td><input type="checkbox" aria-label={'Select '+c.description} checked={selected.includes(c.sourceKey)} onChange={e=>setSelected(s=>e.target.checked?[...s,c.sourceKey]:s.filter(key=>key!==c.sourceKey))}/></td><td>{c.date}</td><td><NavLink to={c.path}>{c.description}</NavLink><small className="section-aside">{c.sourceKey}</small></td><td>{c.lines.filter(l=>l.debitMinor>0).map((l,i)=><div key={i}>{accountName(l.account)} · {money(l.debitMinor)}</div>)}</td><td>{c.lines.filter(l=>l.creditMinor>0).map((l,i)=><div key={i}>{accountName(l.account)} · {money(l.creditMinor)}</div>)}</td></tr>)}</tbody></table></div>:<p>No records ready to post.</p>}{pager}
      <details className="dashboard-disclosure"><summary>Need more details ({state.review.length})</summary><div className="responsive-table"><table><thead><tr><th>Record</th><th>What to check</th><th>Open</th><th>Journal</th></tr></thead><tbody>{state.review.map((r,i)=><tr key={i}><td>{r.description}<small className="section-aside">{r.sourceKey}</small></td><td>{r.reason}</td><td><NavLink to={r.path}>Review</NavLink></td><td><button className="text-button" onClick={()=>{setReference(r.sourceKey);setDescription(r.description);setTab('Journal');setShowForm(true)}}>Prepare entry</button></td></tr>)}</tbody></table></div></details>
      <details><summary>How to start accounts</summary><p>Add opening balances for cash, bank, stock, receivables, payables and owner capital at your chosen opening date. Do not post records already included in the opening balances. Payment and unclassified accounts must be matched before final reports.</p></details>
    </section>}
    {tab==='Journal'&&<section className="overview-panel">
      {showForm&&<form className="accounting-form" onSubmit={e=>{e.preventDefault();void run(()=>postJournal({date,description:reference?description+' ['+reference+']':description,lines:lines.map(l=>({account:l.account,debitMinor:minor(l.debit),creditMinor:minor(l.credit)}))}),'Journal posted.').then(ok=>{if(ok){setShowForm(false);setDescription('');setReference('');setLines([newLine(),newLine()])}})}}>
        <h2>New journal entry</h2>{reference&&<p>Record: {reference}</p>}<div className="onboarding-form"><label>Date<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>Description<input required value={description} onChange={e=>setDescription(e.target.value)} placeholder="What happened?"/></label></div>
        <div className="responsive-table"><table><thead><tr><th>Account</th><th>Debit (Rs)</th><th>Credit (Rs)</th><th/></tr></thead><tbody>{lines.map((line,i)=><tr key={i}><td><select aria-label={'Account '+(i+1)} required value={line.account} onChange={e=>updateLine(i,{account:e.target.value})}><option value="">Choose account</option>{accounts.map(([code,name])=><option key={code} value={code}>{code} · {name}</option>)}</select></td><td><input aria-label={'Debit '+(i+1)} type="number" min="0" step="0.01" value={line.debit} onChange={e=>updateLine(i,{debit:e.target.value})}/></td><td><input aria-label={'Credit '+(i+1)} type="number" min="0" step="0.01" value={line.credit} onChange={e=>updateLine(i,{credit:e.target.value})}/></td><td><button type="button" disabled={lines.length<=2} className="text-button" onClick={()=>setLines(current=>current.filter((_,j)=>j!==i))}>Remove</button></td></tr>)}</tbody></table></div>
        <div className="tutorial-actions"><button type="button" className="secondary-button" onClick={()=>setLines(l=>[...l,newLine()])}>Add line</button><strong>Debit {money(draftDebits)} · Credit {money(draftCredits)}</strong><button className="button-primary" disabled={busy||draftDebits<=0||draftDebits!==draftCredits} type="submit">Post journal</button><button className="secondary-button" type="button" onClick={()=>setShowForm(false)}>Cancel</button></div>
      </form>}
      {reverseId&&<form className="onboarding-form" onSubmit={e=>{e.preventDefault();void run(()=>reverseJournal(reverseId,reverseDate,reason),'Reversal posted.').then(ok=>{if(ok){setReverseId('');setReason('')}})}}>
        <label>Reversal date<input type="date" required value={reverseDate} onChange={e=>setReverseDate(e.target.value)}/></label><label>Reason<input required value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="button-primary" disabled={busy||!reason.trim()} type="submit">Post reversal</button><button className="secondary-button" type="button" onClick={()=>setReverseId('')}>Cancel</button>
      </form>}
      <div className="record-check-toolbar"><label>Find journal<input value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} placeholder="Search"/></label><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Through<input type="date" value={through} onChange={e=>setThrough(e.target.value)}/></label><button className="secondary-button" onClick={()=>download('csv')}>CSV</button><button className="secondary-button" onClick={()=>download('xlsx')}>Excel</button><button className="secondary-button" onClick={()=>window.print()}>Print</button></div>
      {journal.length?<div className="responsive-table"><table><thead><tr><th>Date</th><th>Journal / source</th><th>Debit</th><th>Credit</th><th>Action</th></tr></thead><tbody>{journal.map((e,i)=><tr key={e.id} className={pageRowClass(i)}><td>{e.date}</td><td><strong>{e.description}</strong><small className="section-aside">{e.sourceKey??(e.reversalOf?'Reverses '+e.reversalOf:'Manual journal')}</small></td><td>{e.lines.filter(l=>l.debitMinor).map((l,i)=><div key={i}>{accountName(l.account)} · {money(l.debitMinor)}</div>)}</td><td>{e.lines.filter(l=>l.creditMinor).map((l,i)=><div key={i}>{accountName(l.account)} · {money(l.creditMinor)}</div>)}</td><td>{e.reversalOf||state.reversed.has(e.id)?'Reversal recorded':<button className="text-button" type="button" onClick={()=>{setReverseId(e.id);setReverseDate(today());setReason('')}}>Reverse</button>}</td></tr>)}</tbody></table></div>:<p>No journals posted for these dates.</p>}{pager}
    </section>}
    {tab!=='Review records'&&tab!=='Journal'&&<section className="overview-panel">
      <div className="record-check-toolbar">{(tab==='Profit & loss'||tab==='General ledger')&&<label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>}<label>Through<input type="date" value={through} onChange={e=>setThrough(e.target.value)}/></label><button className="secondary-button" onClick={()=>download('csv')}>CSV</button><button className="secondary-button" onClick={()=>download('xlsx')}>Excel</button><button className="secondary-button" onClick={()=>window.print()}>Print</button></div>
      {tab==='General ledger'?<><h2>General ledger</h2><label>Account<select value={ledgerAccount} onChange={e=>setLedgerAccount(e.target.value)}>{accounts.map(([code,name])=><option key={code} value={code}>{code} · {name}</option>)}</select></label><p>Opening balance: {money(accountOpening)}</p><div className="responsive-table"><table><thead><tr><th>Date</th><th>Journal</th><th>Debit</th><th>Credit</th><th>Running balance (debit minus credit)</th></tr></thead><tbody>{accountRows.map((row,i)=><tr key={row.e.id}><td>{row.e.date}</td><td>{row.e.description}</td><td>{money(row.debit)}</td><td>{money(row.credit)}</td><td>{money(accountOpening+accountRows.slice(0,i+1).reduce((sum,x)=>sum+x.debit-x.credit,0))}</td></tr>)}</tbody></table></div></>:tab==='Profit & loss'?<><h2>Profit and loss</h2><div className="record-check-totals"><div><small>Income</small><strong>{money(report.revenue)}</strong></div><div><small>Costs</small><strong>{money(report.expenses)}</strong></div><div><small>Profit / loss</small><strong>{money(report.profit)}</strong></div></div><div className="responsive-table"><table><thead><tr><th>Account</th><th>Amount</th></tr></thead><tbody>{report.balances.filter(b=>b.type==='Income'||b.type==='Expense').map(b=><tr key={b.code}><td>{b.name}</td><td>{money(b.type==='Income'?b.periodCredit-b.periodDebit:b.periodDebit-b.periodCredit)}</td></tr>)}</tbody></table></div></>:tab==='Balance sheet'?<><h2>Balance sheet</h2><div className="record-check-totals"><div><small>Assets (own)</small><strong>{money(report.assets)}</strong></div><div><small>Liabilities (owe)</small><strong>{money(report.liabilities)}</strong></div><div><small>Owner equity</small><strong>{money(report.equity)}</strong></div></div><div className="responsive-table"><table><thead><tr><th>Account</th><th>Amount</th></tr></thead><tbody>{report.balances.filter(b=>['Asset','Liability','Equity'].includes(b.type)).map(b=><tr key={b.code}><td>{b.name}</td><td>{money(b.type==='Asset'?b.balance:-b.balance)}</td></tr>)}<tr><td>Accumulated profit / loss</td><td>{money(report.equity+report.balances.filter(b=>b.type==='Equity').reduce((s,b)=>s+b.balance,0))}</td></tr></tbody></table></div></>:<><h2>{tab}</h2><div className="responsive-table"><table><thead><tr><th>Code</th><th>Account</th><th>Type</th><th>Debit balance</th><th>Credit balance</th></tr></thead><tbody>{report.balances.filter(b=>tab==='Accounts'||b.balance!==0).map(b=><tr key={b.code}><td>{b.code}</td><td>{b.name}</td><td>{b.type}</td><td>{money(Math.max(b.balance,0))}</td><td>{money(Math.max(-b.balance,0))}</td></tr>)}<tr><th colSpan={3}>Total</th><th>{money(report.debitTotal)}</th><th>{money(report.creditTotal)}</th></tr></tbody></table></div></>}
      <p className="command-empty-copy">Posted entries only. Review all outstanding records and opening balances before using reports as final accounts.</p>
    </section>}
  </div>
}
