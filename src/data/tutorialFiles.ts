import * as XLSX from 'xlsx'
import type { SharedBusinessData } from '../types/data'

export function tutorialSettlementRows(data:SharedBusinessData,kind:'courier'|'bank'){
  if(data.businessProfiles[0]?.id!=='business-tutorial')throw Error('Practice files are only available in the demo shop.')
  const orders=data.orders.filter(o=>o.id.startsWith('DEMO-COD-'))
  return orders.map((o,i)=>{
    const reported=o.expectedNetSettlementMinor-(i===1?20000:0)
    const reference='PRACTICE-PAYOUT-'+o.id
    return kind==='courier'?{order_id:o.id,expected_net:o.expectedNetSettlementMinor/100,reported_net:reported/100,currency:'PKR',courier_name:'Practice Courier',settlement_date:'2026-12-18',batch_reference:'PRACTICE-DEC',tracking_number:o.trackingNumber,settlement_reference:reference,actual_courier_fee:o.expectedCourierFeeMinor/100}
      :{bank_reference:'PRACTICE-BANK-'+o.id,posted_date:'2026-12-19',amount:(reported-(i===2?10000:0))/100,currency:'PKR',direction:'credit',settlement_reference:reference}
  })
}
export function downloadTutorialSettlement(data:SharedBusinessData,kind:'courier'|'bank'){
  const workbook=XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook,XLSX.utils.json_to_sheet(tutorialSettlementRows(data,kind)),kind==='courier'?'Courier settlements':'Bank credits')
  XLSX.writeFile(workbook,'karobar-practice-'+kind+'.xlsx')
}

/** Valid, one-page PDF (ASCII text, standard font, byte offsets and cross-reference table). */
export function createPracticePdf(lines: string[]): Uint8Array<ArrayBuffer> {
  const clean=(value:string)=>value.replace(/[^\x20-\x7e]/g,'-').replace(/[\\()]/g,'\\$&')
  const stream='BT /F1 18 Tf 52 780 Td ('+clean(lines[0])+') Tj /F1 12 Tf '+lines.slice(1).map(line=>'0 -28 Td ('+clean(line)+') Tj').join(' ')+' ET'
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream']
  let pdf='%PDF-1.4\n'
  const offsets=[0]
  objects.forEach((object,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+object+'\nendobj\n'})
  const xref=pdf.length
  pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
  return new TextEncoder().encode(pdf)
}

export function practiceDocuments(data: SharedBusinessData) {
  if(data.businessProfiles[0]?.provenance!=='demo') return []
  const shop=data.businessProfiles[0].name
  // IndexedDB returns records in key order; pick the same examples before and after saving.
  const byId=<T extends {id:string}>(rows:T[])=>[...rows].sort((a,b)=>a.id.localeCompare(b.id))
  const bills=byId(data.supplierBills),expenses=byId(data.expenses),payments=byId(data.paymentRecords)
  const bill=bills.find(b=>b.id.includes('-EX-PO-')) ?? bills[0]
  const expense=expenses.find(e=>e.status==='paid')
  const payment=payments.find(p=>p.payerType==='supplier') ?? payments[0]
  const rs=(amount:number)=>'PKR '+(amount/100).toFixed(2)
  const docs:Array<{kind:'supplier_bill'|'expense'|'payment';recordId:string;name:string;lines:string[]}>=[]
  if(bill)docs.push({kind:'supplier_bill',recordId:bill.id,name:'Supplier bill',lines:['Supplier bill',shop,data.suppliers.find(s=>s.id===bill.supplierId)?.name??'Supplier',bill.billNumber,'Date: '+bill.issueDate,'Total: '+rs(bill.amountMinor),'Practice document - not a real bill']})
  if(expense)docs.push({kind:'expense',recordId:expense.id,name:'Expense receipt',lines:['Expense receipt',shop,expense.description,'Date: '+expense.date,'Total: '+rs(expense.amountMinor),'Practice document - not a real receipt']})
  if(payment)docs.push({kind:'payment',recordId:payment.id,name:'Payment receipt',lines:['Payment receipt',shop,payment.payerReference,'Reference: '+payment.id,'Date: '+payment.paidAt,'Paid: '+rs(payment.amountMinor),'Practice document - not a real payment']})
  return docs
}
export function downloadPracticeDocument(doc: ReturnType<typeof practiceDocuments>[number]) {
  const url=URL.createObjectURL(new Blob([createPracticePdf(doc.lines)],{type:'application/pdf'}))
  const link=document.createElement('a');link.href=url;link.download=doc.recordId+'.pdf';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function downloadPracticeWorkbook(data: SharedBusinessData) {
  if(data.businessProfiles[0]?.provenance!=='demo') return
  const book=XLSX.utils.book_new()
  const sheet=(name:string,rows:Record<string,unknown>[])=>XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet(rows),name)
  sheet('Products',data.products.map(p=>({SKU:p.sku,Name:p.name,Category:p.category,Price:p.sellingPriceMinor/100,Cost:p.purchaseCostMinor/100,Stock:p.physicalStock})))
  sheet('Sales',data.orders.map(o=>({Order:o.id,Date:o.orderDate,Buyer:data.customers.find(c=>c.id===o.customerId)?.displayName??'Walk-in',Total:o.grossTotalMinor/100,Method:o.paymentMethod,Status:o.status})))
  sheet('Supplier bills',data.supplierBills.map(b=>({Bill:b.billNumber,Supplier:data.suppliers.find(s=>s.id===b.supplierId)?.name,Date:b.issueDate,Amount:b.amountMinor/100,Status:b.status})))
  sheet('Payments',data.paymentRecords.map(p=>({Reference:p.id,Date:p.paidAt,Party:p.payerReference,Amount:p.amountMinor/100,Method:p.method})))
  sheet('Expenses',data.expenses.map(e=>({Reference:e.id,Date:e.date,Expense:e.description,Amount:e.amountMinor/100,Status:e.status})))
  XLSX.writeFile(book,'karobar-demo-records.xlsx')
}
