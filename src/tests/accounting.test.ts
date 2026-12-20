import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createTutorialData } from '../data/tutorialData'
import { accountingReport, checkJournal, credit, debit, deriveAccounting, postedAccounting } from '../domain/accounting'
import { postJournal, postSourceJournals, reverseJournal } from '../services/accountingRepository'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import { createBackupFile, parseBackupFile } from '../services/backup'
import { saveSupplier } from '../services/khataRepository'
import { savePurchaseOrder, receivePurchaseOrder } from '../services/purchaseRepository'
const date='2026-12-20'
beforeEach(async()=>{await replaceAllBusinessData(createTutorialData())})
describe('persistent double-entry accounting',()=>{
  it('rejects unbalanced, unknown, same-account and invalid date entries',()=>{
    for(const lines of [[debit('1000',100),credit('3000',99)],[debit('UNKNOWN',100),credit('3000',100)],[debit('1000',100),credit('1000',100)]])
      expect(()=>checkJournal({date,description:'Test',lines})).toThrow()
    expect(()=>checkJournal({date:'2026-02-30',description:'Test',lines:[debit('1000',100),credit('3000',100)]})).toThrow()
  })
  it('posts reviewed source entries atomically, refuses duplicate/stale requests and preserves backup',async()=>{
    const data=await getAllBusinessData()
    const {pending,review}=postedAccounting(data)
    expect(pending.some(e=>e.sourceKey.startsWith('sale:'))).toBe(true)
    expect(review.some(e=>e.sourceKey.startsWith('fx-invoice:'))).toBe(true)
    pending.forEach(checkJournal)
    await postSourceJournals(pending)
    await expect(postSourceJournals(pending)).rejects.toThrow()
    const saved=await getAllBusinessData()
    expect(saved.accountingEntries?.length).toBe(pending.length)
    expect(parseBackupFile(JSON.stringify(createBackupFile(saved))).accountingEntries).toEqual(saved.accountingEntries)
    expect(postedAccounting(saved).pending).toHaveLength(0)
    const report=accountingReport(saved.accountingEntries!,date)
    expect(report.debitTotal).toBe(report.creditTotal)
    expect(report.assets).toBe(report.liabilities+report.equity)
  })
  it('posts opening, sale, cost, expense and immutable reversal; period and balance sheet agree',async()=>{
    const initial=await postJournal({date:'2026-12-01',description:'Opening',lines:[debit('1000',1000000),credit('3000',1000000)]})
    await postJournal({date,description:'Sale',lines:[debit('1000',50000),credit('4000',50000)]})
    const cost=await postJournal({date,description:'Cost',lines:[debit('5000',20000),credit('1200',20000)]})
    const expenses=await postJournal({date,description:'Expense',lines:[debit('5100',5000),credit('1000',5000)]})
    await reverseJournal(expenses.id,date,'Entered twice')
    await expect(reverseJournal(expenses.id,date,'Again')).rejects.toThrow()
    const saved=(await getAllBusinessData()).accountingEntries!
    expect(saved.find(e=>e.id===initial.id)).toEqual(initial)
    expect(saved.find(e=>e.id===cost.id)).toEqual(cost)
    const result=accountingReport(saved,date,date)
    expect(result.profit).toBe(30000)
    expect(result.assets).toBe(result.liabilities+result.equity)
    expect(result.debitTotal).toBe(result.creditTotal)
    expect(result.balances.find(b=>b.code==='1000')?.opening).toBe(1000000)
  })
  it('posts receipt once rather than treating purchase order as expense; concurrent changes retain journal',async()=>{
    const data=await getAllBusinessData()
    const v=data.productVariants![0],loc=data.locations![0],supplier=data.suppliers[0]
    const before=data.accountingEntries!.length
    const order=await savePurchaseOrder({poNumber:'TEST-PO',supplierId:supplier.id,locationId:loc.id,orderDate:date,currency:'PKR',lines:[{variantId:v.id,orderedQty:2,unitCostMinor:10000}]})
    const saved=await getAllBusinessData()
    expect(deriveAccounting(saved).candidates.some(c=>c.sourceKey.includes(order.id))).toBe(false)
    const line=saved.purchaseOrderLines!.find(l=>l.purchaseOrderId===order.id)!
    await Promise.all([postJournal({date,description:'Capital',lines:[debit('1000',10000),credit('3000',10000)]}),saveSupplier({name:'New vendor'})])
    const received=await receivePurchaseOrder({purchaseOrderId:order.id,grnNumber:'TEST-GRN',receivedDate:date,sourceKey:'TEST-RECEIPT',lines:[{purchaseOrderLineId:line.id,receivedQty:2}]})
    const final=await getAllBusinessData()
    expect(final.accountingEntries!.length).toBe(before+1)
    expect(final.suppliers.some(s=>s.name==='New vendor')).toBe(true)
    const draft=deriveAccounting(final).candidates.find(c=>c.sourceKey==='receipt:'+received.id)!
    expect(draft.lines).toEqual([debit('1200',20000),credit('2010',20000)])
  })
  it('flags source edits instead of overwriting posted records',async()=>{
    const source=(await getAllBusinessData())
    const entry=deriveAccounting(source).candidates.find(c=>c.sourceKey.startsWith('sale:'))!
    await postSourceJournals([entry])
    const changed=await getAllBusinessData()
    const order=changed.orders.find(o=>'sale:'+o.id===entry.sourceKey)!
    order.status='cancelled'
    await replaceAllBusinessData(changed)
    const state=postedAccounting(await getAllBusinessData())
    expect(state.entries).toHaveLength(1)
    expect(state.review.some(r=>r.sourceKey===entry.sourceKey&&r.reason.includes('changed'))).toBe(true)
  })
})

it('practice files match actual delivered orders, with clear deductions and unique references',async()=>{
  const {tutorialSettlementRows}=await import('../data/tutorialFiles')
  const data=await getAllBusinessData(),courier=tutorialSettlementRows(data,'courier'),bank=tutorialSettlementRows(data,'bank')
  expect(courier).toHaveLength(4)
  expect(bank).toHaveLength(4)
  expect(new Set(courier.map(r=>r.settlement_reference)).size).toBe(4)
  const actual=data.orders.filter(o=>o.id.startsWith('DEMO-COD-')).reduce((sum,o)=>sum+o.expectedNetSettlementMinor,0)
  expect(courier.reduce((sum,r)=>sum+(r.reported_net??0)*100,0)).toBe(actual-20000)
  expect(bank.reduce((sum,r)=>sum+(r.amount??0)*100,0)).toBe(actual-30000)
  for(const p of data.products){
    const balances=data.stockBalances!.filter(b=>b.productId===p.id)
    expect(balances.reduce((sum,b)=>sum+b.onHand,0)).toBe(p.physicalStock)
  }
})

it('preserves attached document bytes in a JSON backup',async()=>{
  const data=await getAllBusinessData()
  const bytes=new Uint8Array([0,1,2,127,128,255])
  data.documentBlobs.push({id:'test-blob',documentId:'test-document',fileName:'receipt.pdf',mimeType:'application/pdf',createdAt:'2026-12-20T00:00:00Z',data:bytes.buffer})
  const restored=parseBackupFile(JSON.stringify(createBackupFile(data)))
  expect(new Uint8Array(restored.documentBlobs[0].data)).toEqual(bytes)
})

it('prevents stale or unrelated cloud backup writes',async()=>{
  const {assertRevision}=await import('../services/cloudBackup')
  expect(()=>assertRevision(null,'a',null)).not.toThrow()
  expect(()=>assertRevision({businessId:'a',revision:1},'a',2)).toThrow()
  expect(()=>assertRevision({businessId:'b',revision:2},'a',2)).toThrow()
  expect(()=>assertRevision({businessId:'a',revision:2},'a',2)).not.toThrow()
})
