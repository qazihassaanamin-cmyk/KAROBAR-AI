import type { SharedBusinessData, TenderMethod } from '../types/data'

/** Add complete business transactions, not separate dashboard-only figures. */
export function expandDemo(data: SharedBusinessData, grocery: boolean): SharedBusinessData {
  data.orderTenders ??= []
  const prefix = grocery ? 'K-EX' : 'C-EX'
  const date = data.businessProfiles[0].snapshotDate
  const day = (offset: number) => {
    const d = new Date(date + 'T12:00:00Z')
    d.setUTCDate(d.getUTCDate() + offset)
    return d.toISOString().slice(0, 10)
  }
  const stamp = (offset: number) => day(offset) + 'T12:00:00Z'
  const products = data.products.filter(p => p.physicalStock >= 8)
  // Opening inventory must precede these historical sales and purchases.
  for (const movement of data.stockMovements) {
    if (movement.kind === 'adjustment' && /opening/i.test(movement.note) && movement.occurredAt.slice(0,10) > day(-35))
      movement.occurredAt=stamp(-35)
  }
  for (const cost of data.productCostHistory) if (cost.effectiveDate > day(-35)) cost.effectiveDate=day(-35)
  const location = data.locations!.find(l => l.isDefault)!
  const buyers = ['Amna', 'Rashid', 'Sana', 'Imran', 'Mariam', 'Faisal', 'Noor', 'Zeeshan']
  buyers.forEach((displayName, i) => data.customers.push({id:prefix+'-buyer-'+i,displayName,countryCode:'PK',provenance:'demo',createdAt:stamp(-30),updatedAt:stamp(0)}))
  const customers = data.customers.filter(c => c.id.startsWith(prefix+'-buyer-'))
  const stockChange = (productId: string, quantity: number, kind: 'dispatch' | 'purchase_receipt', source: string, i: number, when: number) => {
    const p = data.products.find(p => p.id === productId)!
    const v = data.productVariants!.find(v => v.productId === productId)!
    const balance = data.stockBalances!.find(b => b.variantId === v.id && b.locationId === location.id)!
    const delta = kind === 'dispatch' ? -quantity : quantity
    if (balance.onHand + delta < 0) throw Error('Demo stock would be negative')
    p.physicalStock += delta
    v.physicalStock += delta
    balance.onHand += delta
    data.stockMovements.push({id:source+'-movement-'+i,productId,variantId:v.id,locationId:location.id,quantity,unitCostMinor:v.purchaseCostMinor,kind,sourceKey:source,occurredAt:stamp(when),note:kind==='dispatch'?'Shop sale':'Supplier delivery',provenance:'demo'})
    return v
  }
  // Received stock, a supplier bill, and a part payment share the same references.
  const suppliers = data.suppliers.filter(s => !grocery || s.id !== 'k-supplier-grocery')
  for (let i=0;i<3;i++) {
    const supplier=suppliers[i%suppliers.length], p=products[(i*3+2)%products.length]
    const v=data.productVariants!.find(v=>v.productId===p.id)!
    const po=prefix+'-PO-'+(i+1), grn=po+'-GRN', bill=po+'-BILL', qty=8+i*3, amount=qty*v.purchaseCostMinor
    const when=-24+i*5
    data.purchaseOrders!.push({id:po,poNumber:po,supplierId:supplier.id,locationId:location.id,orderDate:day(when-1),expectedDate:day(when),status:'received',currency:'PKR',expectedShippingMinor:0,expectedOtherCostMinor:0,provenance:'demo',createdAt:stamp(when-1),updatedAt:stamp(when)})
    data.purchaseOrderLines!.push({id:po+'-line',purchaseOrderId:po,productId:p.id,variantId:v.id,orderedQty:qty,receivedQty:qty,unitCostMinor:v.purchaseCostMinor,discountMinor:0})
    data.goodsReceipts!.push({id:grn,grnNumber:grn,purchaseOrderId:po,supplierId:supplier.id,locationId:location.id,receivedDate:day(when),status:'confirmed',sourceKey:grn,provenance:'demo',createdAt:stamp(when)})
    data.goodsReceiptLines!.push({id:grn+'-line',goodsReceiptId:grn,purchaseOrderLineId:po+'-line',productId:p.id,variantId:v.id,receivedQty:qty,damagedQty:0,unitCostMinor:v.purchaseCostMinor,allocatedLandedCostMinor:0,landedUnitCostMinor:v.purchaseCostMinor})
    stockChange(p.id,qty,'purchase_receipt',grn,0,when)
    data.supplierBills.push({id:bill,billNumber:bill,supplierId:supplier.id,issueDate:day(when),dueDate:day(i*7),amountMinor:amount,currency:'PKR',status:i===0?'paid':'partly_paid',purchaseOrderId:po,goodsReceiptId:grn,provenance:'demo',createdAt:stamp(when),updatedAt:stamp(-2)})
    const paid=i===0?amount:Math.floor(amount/2),id=bill+'-payment'
    data.paymentRecords.push({id,payerType:'supplier',payerReference:supplier.name,supplierId:supplier.id,paidAt:day(-2),amountMinor:paid,currency:'PKR',method:'cash',sourceKey:id,provenance:'demo'})
    data.paymentAllocations.push({id:id+'-allocation',paymentRecordId:id,targetType:'supplier_bill',targetId:bill,allocatedMinor:paid,currency:'PKR',createdAt:stamp(-2)})
  }
  // Repeat buyers, different dates, mixed payment habits, linked invoices and real stock.
  for(let i=0;i<32;i++){
    const id=prefix+'-SALE-'+(i+1), invoiceId=id+'-INV', when=-25+Math.floor(i*25/31)
    const customerId=customers[i%customers.length].id
    const method: TenderMethod = (['cash','mobile_wallet','credit','cash','bank_transfer','cash'] as const)[i%6]
    const items = [products[i%products.length], ...(i%3===0?[products[(i+5)%products.length]]:[])]
    let total=0
    items.forEach((p,j)=>{
      const qty=1+(i%4===0?1:0), v=stockChange(p.id,qty,'dispatch',id,j,when)
      const amount=qty*v.sellingPriceMinor;total+=amount
      data.orderItems.push({id:id+'-item-'+j,orderId:id,productId:p.id,variantId:v.id,locationId:location.id,sku:v.sku,quantity:qty,unitPriceMinor:v.sellingPriceMinor,discountMinor:0,lineTotalMinor:amount})
      data.invoiceLines.push({id:invoiceId+'-line-'+j,invoiceId,productId:p.id,variantId:v.id,sku:v.sku,description:p.name,quantity:qty,unitPriceMinor:v.sellingPriceMinor,discountMinor:0,lineTotalMinor:amount})
    })
    const credit=method==='credit', tender=id+'-tender'
    const paid=credit?(i%2===0?Math.floor(total/3):0):total
    data.orders.push({id,customerId,channel:grocery?'pos':i%4===0?'whatsapp':'pos',orderDate:day(when),status:'confirmed',paymentMethod:method,fulfilmentStatus:'delivered',deliveryDate:day(when),currency:'PKR',discountMinor:0,shippingMinor:0,grossTotalMinor:total,tenderTotalMinor:total,changeDueMinor:0,expectedCourierFeeMinor:0,expectedNetSettlementMinor:total,provenance:'demo',createdAt:stamp(when),updatedAt:stamp(when)})
    data.invoices.push({id:invoiceId,orderId:id,customerId,invoiceNumber:invoiceId,issueDate:day(when),dueDate:credit?day(when+14):undefined,status:paid===total?'paid':paid?'partly_paid':'unpaid',currency:'PKR',discountMinor:0,shippingMinor:0,manualTaxMinor:0,totalMinor:total,paidMinor:paid,provenance:'demo'})
    data.orderTenders!.push({id:tender,orderId:id,method,amountMinor:total,createdAt:stamp(when)})
    if(paid){
      const pid=id+'-payment', paidAt=credit?day(0):day(when)
      data.paymentRecords.push({id:pid,payerType:'customer',payerReference:id,customerId,paidAt,amountMinor:paid,currency:'PKR',method:credit||method==='cash'?'cash':'manual',sourceKey:credit?pid:'order:'+id+':tender:'+tender,provenance:'demo'})
      data.paymentAllocations.push({id:pid+'-allocation',paymentRecordId:pid,targetType:'invoice',targetId:invoiceId,allocatedMinor:paid,currency:'PKR',createdAt:paidAt+'T12:00:00Z'})
    }
  }
  for (const [i,desc,category,rupees] of [[0,'Shop cleaning','other',grocery?450:1200],[1,'Local delivery charge','other',grocery?350:1600],[2,'Social media promotion','advertising',grocery?500:3500]] as const) {
    data.expenses.push({id:prefix+'-expense-'+i,date:day(-5+i),category,description:desc,amountMinor:rupees*100,currency:'PKR',status:'paid',provenance:'demo'})
  }
  return data
}
