import { checkJournal, credit, debit, postedAccounting } from '../domain/accounting'
import { createPracticePdf, practiceDocuments } from './tutorialFiles'
import type { SharedBusinessData, SourceDocument, DocumentBlob, ExtractedDocumentFields } from '../types/data'
import { getAllBusinessData, mutateBusinessDataAtomically } from '../services/database'

export const isGuidedDemo=(data:SharedBusinessData)=>['business-tutorial','business-kiryana-demo'].includes(data.businessProfiles[0]?.id)&&data.businessProfiles[0]?.provenance==='demo'

/** Only the opted-in practice shop receives automatically posted example journals. */
export function populateDemoAccounts(data:SharedBusinessData) {
  if(!isGuidedDemo(data))throw Error('This is only for demo shops.')
  data.accountingEntries??=[]
  if(!data.accountingEntries.length){
    const dates=data.stockMovements.filter(m=>m.kind==='adjustment').map(m=>m.occurredAt.slice(0,10)).sort()
    const openingDate=dates[0]??data.businessProfiles[0].snapshotDate
    const stock=data.products.reduce((s,p)=>s+p.openingStock*p.purchaseCostMinor,0)
    let cash=data.financialObligations.find(o=>o.id==='opening-cash')
    if(!cash){cash={id:'opening-cash',name:'Starting cash',amountMinor:5000000,currency:'PKR',dueDate:openingDate,kind:'other_receivable',status:'received',certainty:'actual',sourceKey:'opening-cash'};data.financialObligations.push(cash)}
    const receivable=data.customers.reduce((s,c)=>s+(c.openingBalanceMinor??0),0)
    const payable=data.suppliers.reduce((s,c)=>s+c.openingBalanceMinor,0)
    const equity=stock+cash.amountMinor+receivable-payable
    const lines=[debit('1000',cash.amountMinor),debit('1200',stock),debit('1100',receivable),credit('2000',payable),equity>=0?credit('3000',equity):debit('3000',-equity)].filter(l=>l.debitMinor||l.creditMinor)
    const entry={id:'demo-opening-journal',date:openingDate,description:'Opening cash and stock',lines,createdAt:openingDate+'T08:00:00Z'}
    checkJournal(entry);data.accountingEntries.push(entry)
  }
  const reversed=postedAccounting(data).reversed
  // Never automatically re-post a deliberately reversed source.
  const used=new Set(data.accountingEntries.filter(e=>e.sourceKey||reversed.has(e.id)).map(e=>e.sourceKey))
  for(const c of postedAccounting(data).pending) if(!used.has(c.sourceKey)){
    const entry={id:'demo-journal-'+c.sourceKey,date:c.date,description:c.description,lines:c.lines,sourceKey:c.sourceKey,sourceFingerprint:c.sourceFingerprint,createdAt:c.date+'T18:00:00Z'}
    checkJournal(entry);data.accountingEntries.push(entry)
  }
}
export async function loadDemoAccounts() {return mutateBusinessDataAtomically(data=>{populateDemoAccounts(data);return data.accountingEntries!.length})}

export async function prepareDemoDocuments(data:SharedBusinessData) {
  if(!isGuidedDemo(data))return []
  const results:Array<{document:SourceDocument;blob:DocumentBlob}>=[]
  for(const doc of practiceDocuments(data)){
    const bill=data.supplierBills.find(b=>b.id===doc.recordId),expense=data.expenses.find(e=>e.id===doc.recordId),payment=data.paymentRecords.find(p=>p.id===doc.recordId)
    const fields:ExtractedDocumentFields={vendor:bill?data.suppliers.find(s=>s.id===bill.supplierId)?.name:expense?.description??payment?.payerReference,documentReference:bill?.billNumber??doc.recordId,date:bill?.issueDate??expense?.date??payment?.paidAt,total:(bill?.amountMinor??expense?.amountMinor??payment?.amountMinor??0)/100,currency:'PKR'}
    const bytes=createPracticePdf(doc.lines).buffer
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
    const id='demo-doc-'+doc.recordId,blobId=id+'-blob',timestamp=new Date().toISOString(),fileName=doc.recordId+'.pdf'
    const document:SourceDocument={id,blobId,name:doc.name,kind:doc.kind,linkedExpenseId:expense?.id,linkedSupplierBillId:bill?.id,linkedPaymentRecordId:payment?.id,fileName,mimeType:'application/pdf',fileSizeBytes:bytes.byteLength,fileHash:hash,status:'needs_review',extractedFields:fields,validationIssues:[],confirmedByUser:false,createdAt:timestamp,updatedAt:timestamp,provenance:'demo',audit:[{id:id+'-audit',actor:'system',action:'uploaded',at:timestamp,note:'Practice receipt attached to an existing demo record.'}]}
    results.push({document,blob:{id:blobId,documentId:id,fileName,mimeType:'application/pdf',data:bytes,createdAt:timestamp}})
  }
  return results
}
function appendDocuments(data:SharedBusinessData,prepared:Awaited<ReturnType<typeof prepareDemoDocuments>>) {
  for(const {document,blob} of prepared){
    if(data.sourceDocuments.some(d=>d.id===document.id||d.fileHash===document.fileHash))continue
    const target= document.linkedExpenseId?data.expenses.find(e=>e.id===document.linkedExpenseId):document.linkedSupplierBillId?data.supplierBills.find(b=>b.id===document.linkedSupplierBillId):data.paymentRecords.find(p=>p.id===document.linkedPaymentRecordId)
    if(!target||target.amountMinor!==Math.round((document.extractedFields?.total??0)*100))continue
    data.sourceDocuments.push(document);data.documentBlobs.push(blob)
    if(document.linkedExpenseId){const exp=data.expenses.find(e=>e.id===document.linkedExpenseId)!;if(!exp.documentId){exp.documentId=document.id;exp.documentKind='expense'}}
  }
}
export async function loadDemoDocuments(){
  const before=await getAllBusinessData();const docs=await prepareDemoDocuments(before)
  return mutateBusinessDataAtomically(data=>{if(!isGuidedDemo(data)||data.businessProfiles[0].id!==before.businessProfiles[0].id)throw Error('Shop changed. Try again.');appendDocuments(data,docs)})
}
export async function readyDemo(data:SharedBusinessData){
  if(!isGuidedDemo(data))return data
  populateDemoAccounts(data)
  appendDocuments(data,await prepareDemoDocuments(data))
  return data
}
