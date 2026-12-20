import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { SharedBusinessData } from '../types/data'
import { getAllBusinessData } from '../services/database'

export default function BusinessSearch(){
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[data,setData]=useState<SharedBusinessData|null>(null),[error,setError]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const button=useRef<HTMLButtonElement>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const navigate=useNavigate()
  const close=()=>{setOpen(false);setQuery('');button.current?.focus()}
  useEffect(()=>{const key=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setOpen(true)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
  useEffect(()=>{if(!open)return;let active=true;void getAllBusinessData().then(snapshot=>{if(active){setData(snapshot);setError('')}}).catch(()=>{if(active)setError('Could not load records.')});return()=>{active=false}},[open])
  useEffect(()=>{if(open){dialog.current?.showModal();input.current?.focus()}else dialog.current?.close()},[open])
  const hits=data?[
    ...data.products.map(p=>({id:p.id,name:p.name,detail:p.sku,type:'Product',path:'/catalogue?q='+encodeURIComponent(p.sku)})),
    ...(data.productVariants??[]).map(p=>({id:p.id,name:p.displayName,detail:p.sku,type:'Product option',path:'/catalogue?q='+encodeURIComponent(p.sku)})),
    ...data.customers.map(c=>({id:c.id,name:c.displayName,detail:c.phone??'',type:'Customer',path:'/sales-inventory?tab=customers&q='+encodeURIComponent(c.displayName)})),
    ...data.orders.map(o=>({id:o.id,name:o.id,detail:o.orderDate,type:'Sale',path:'/sales-inventory?tab=orders&q='+encodeURIComponent(o.id)})),
    ...data.invoices.map(i=>({id:i.id,name:i.invoiceNumber,detail:i.orderId??'',type:'Invoice',path:'/sales-inventory?tab=invoices&q='+encodeURIComponent(i.invoiceNumber)})),
    ...data.suppliers.map(s=>({id:s.id,name:s.name,detail:s.phone??'',type:'Supplier',path:'/khata?tab=suppliers&q='+encodeURIComponent(s.name)})),
    ...data.supplierBills.map(b=>({id:b.id,name:b.billNumber,detail:data.suppliers.find(s=>s.id===b.supplierId)?.name??'',type:'Supplier bill',path:'/purchases'})),
    ...(data.purchaseOrders??[]).map(p=>({id:p.id,name:p.poNumber,detail:data.suppliers.find(s=>s.id===p.supplierId)?.name??'',type:'Purchase order',path:'/purchases'})),
    ...data.bankTransactions.map(t=>({id:t.id,name:t.bankReference,detail:t.postedAt,type:'Bank payment',path:'/settlements'})),
    ...data.exportInvoices.map(i=>({id:i.id,name:i.reference,detail:i.clientName??'',type:'Foreign invoice',path:'/fxtrace'})),
    ...(data.accountingEntries??[]).map(e=>({id:e.id,name:e.description,detail:e.sourceKey??e.date,type:'Account entry',path:'/accounting'})),
  ]:[]
  const terms=query.trim().toLowerCase().split(/\s+/)
  const matches=query.trim()?hits.filter(h=>terms.every(term=>[h.id,h.name,h.detail,h.type].join(' ').toLowerCase().includes(term))).slice(0,30):[]
  return <><button ref={button} className="secondary-button global-search-button" aria-label="Search business records" title="Search records (Ctrl+K)" onClick={()=>setOpen(true)}><Search size={16}/><span>Search</span></button>
    <dialog ref={dialog} className="global-search-dialog" onCancel={e=>{e.preventDefault();close()}}><div className="global-search-header"><h2>Find a record</h2><button className="icon-button" aria-label="Close search" onClick={close}><X size={18}/></button></div><label className="global-search-field"><Search size={18}/><input ref={input} aria-label="Search products, buyers, orders and payments" placeholder="Product, customer, invoice…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    {error?<p role="alert">{error}</p>:!data?<p>Loading records…</p>:query.trim()&&!matches.length?<p>No records found.</p>:!query.trim()?<p>Search your saved business records.</p>:<ul>{matches.map((hit,i)=><li key={hit.type+hit.id+i}><button onClick={()=>{navigate(hit.path);close()}}><div><strong>{hit.name}</strong><small>{hit.detail}</small></div><span>{hit.type}</span></button></li>)}</ul>}
    </dialog></>
}
