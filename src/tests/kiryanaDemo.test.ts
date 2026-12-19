import { describe,it,expect } from 'vitest'
import { createKiryanaDemo } from '../data/kiryanaDemo'
import { customerOutstanding,supplierOutstanding } from '../domain/khata'
import { deriveAccounting,checkJournal } from '../domain/accounting'
import { createBackupFile,parseBackupFile } from '../services/backup'

describe('kiryana demo',()=>{
  it('uses the same records for stock, sales, khata and supplier bills',()=>{
    const data=createKiryanaDemo()
    expect(data.products.length).toBe(17)
    expect(data.orders.length).toBe(10)
    expect(data.courierSettlementLines).toHaveLength(0)
    expect(data.exportInvoices).toHaveLength(0)
    expect(customerOutstanding(data,'k-buyer-nadeem')).toBe(179000)
    expect(supplierOutstanding(data,'k-supplier-grocery')).toBe(98000)
    for(const p of data.products){
      const dispatch=data.stockMovements.filter(m=>m.productId===p.id&&m.kind==='dispatch').reduce((s,m)=>s+m.quantity,0)
      const receipt=data.stockMovements.filter(m=>m.productId===p.id&&m.kind==='purchase_receipt').reduce((s,m)=>s+m.quantity,0)
      expect(p.physicalStock).toBe(p.openingStock+receipt-dispatch)
      expect(data.stockBalances!.filter(b=>b.productId===p.id).reduce((s,b)=>s+b.onHand,0)).toBe(p.physicalStock)
    }
    for(const order of data.orders){
      expect(data.orderItems.filter(i=>i.orderId===order.id).reduce((s,i)=>s+i.lineTotalMinor,0)).toBe(order.grossTotalMinor)
      expect(data.invoices.find(i=>i.orderId===order.id)?.totalMinor).toBe(order.grossTotalMinor)
    }
    const ledger=deriveAccounting(data)
    ledger.candidates.forEach(checkJournal)
    expect(ledger.candidates.some(e=>e.sourceKey==='receipt:k-grn-1')).toBe(true)
    expect(parseBackupFile(JSON.stringify(createBackupFile(data))).businessProfiles[0].name).toBe('Mohalla Kiryana Store')
  })
})
