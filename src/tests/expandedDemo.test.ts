import {describe,it,expect} from 'vitest'
import {createKiryanaDemo} from '../data/kiryanaDemo'
import {createTutorialData} from '../data/tutorialData'
import {createPracticePdf,practiceDocuments} from '../data/tutorialFiles'
import {deriveAccounting,checkJournal} from '../domain/accounting'

describe('expanded demo shop records',()=>{
  for(const [name,create] of [['clothing',createTutorialData],['kiryana',createKiryanaDemo]] as const){
    it(name+' links new orders, invoices, payments, purchases and stock balances',()=>{
      const data=create()
      const orders=data.orders.filter(o=>o.id.includes('-EX-SALE-'))
      expect(orders).toHaveLength(32)
      for(const order of orders){
        expect(data.customers.some(c=>c.id===order.customerId)).toBe(true)
        const invoice=data.invoices.find(i=>i.orderId===order.id)!
        expect(invoice.totalMinor).toBe(order.grossTotalMinor)
        expect(data.invoiceLines.filter(l=>l.invoiceId===invoice.id).reduce((a,l)=>a+l.lineTotalMinor,0)).toBe(invoice.totalMinor)
        expect(data.paymentAllocations.filter(a=>a.targetId===invoice.id).reduce((a,l)=>a+l.allocatedMinor,0)).toBe(invoice.paidMinor)
      }
      for(const p of data.products) {
        expect(p.physicalStock).toBeGreaterThanOrEqual(0)
        expect(data.stockBalances!.filter(b=>b.productId===p.id).reduce((a,b)=>a+b.onHand,0)).toBe(p.physicalStock)
      }
      for (const b of data.supplierBills.filter(b=>b.id.includes('-EX-PO-'))) {
        expect(data.goodsReceiptLines!.filter(l=>l.goodsReceiptId===b.goodsReceiptId).reduce((a,l)=>a+l.receivedQty*l.landedUnitCostMinor,0)).toBe(b.amountMinor)
        expect(data.paymentAllocations.filter(a=>a.targetId===b.id).reduce((a,l)=>a+l.allocatedMinor,0)).toBeLessThanOrEqual(b.amountMinor)
      }
      deriveAccounting(data).candidates.forEach(checkJournal)
      const docs=practiceDocuments(data)
      expect(docs.map(d=>d.kind)).toEqual(['supplier_bill','expense','payment'])
      for(const doc of docs){
        const pdf=new TextDecoder().decode(createPracticePdf(doc.lines))
        expect(pdf.startsWith('%PDF-1.4')).toBe(true)
        const offset=Number(pdf.match(/startxref\n(\d+)/)?.[1])
        expect(pdf.slice(offset,offset+4)).toBe('xref')
        expect(pdf).toContain('Practice document')
      }
    })
  }
})
