import { mutateBusinessDataAtomically } from './database'
import type { Invoice } from '../types/data'

export async function saveVoiceInvoice(customerId:string,lines:Array<{variantId:string;quantity:number;unitPriceMinor:number}>,confirmed:boolean,expectedBusinessId:string){
  if(!confirmed)throw Error('Confirm the invoice first.')
  return mutateBusinessDataAtomically(data=>{
    if(data.businessProfiles[0]?.id!==expectedBusinessId)throw Error('The business changed. Start again.')
    if(!data.customers.some(c=>c.id===customerId))throw Error('Choose a saved customer.')
    if(!lines.length||lines.length>30)throw Error('Add 1–30 items.')
    const at=new Date().toISOString(),date=at.slice(0,10),orderId='order-'+crypto.randomUUID(),invoiceId='invoice-'+crypto.randomUUID()
    const items=lines.map(line=>{
      const v=data.productVariants?.find(v=>v.id===line.variantId&&v.active)
      if(!v||v.sellingPriceMinor!==line.unitPriceMinor)throw Error('An item or price changed. Review the draft again.')
      if(!Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>10000)throw Error('Enter a whole quantity from 1 to 10,000.')
      const p=data.products.find(p=>p.id===v.productId&&p.active)
      if(!p)throw Error('Product no longer available.')
      return {id:'item-'+crypto.randomUUID(),orderId,productId:p.id,variantId:v.id,sku:v.sku,quantity:line.quantity,unitPriceMinor:v.sellingPriceMinor,discountMinor:0,lineTotalMinor:v.sellingPriceMinor*line.quantity}
    })
    const total=items.reduce((sum,item)=>sum+item.lineTotalMinor,0)
    if(!Number.isSafeInteger(total)||total<=0)throw Error('Invoice total is not valid.')
    data.orders.push({id:orderId,customerId,channel:'pos',orderDate:date,status:'draft',paymentMethod:'credit',fulfilmentStatus:'pending',currency:'PKR',discountMinor:0,shippingMinor:0,grossTotalMinor:total,tenderTotalMinor:0,changeDueMinor:0,expectedCourierFeeMinor:0,expectedNetSettlementMinor:total,provenance:'manual',createdAt:at,updatedAt:at})
    data.orderItems.push(...items)
    const next=data.invoices.reduce((max,i)=>Math.max(max,Number(i.invoiceNumber.match(/(\d+)$/)?.[1]??0)),0)+1
    const invoice:Invoice={id:invoiceId,orderId,customerId,invoiceNumber:'INV-'+String(next).padStart(4,'0'),issueDate:date,status:'draft',currency:'PKR',discountMinor:0,shippingMinor:0,manualTaxMinor:0,totalMinor:total,paidMinor:0,provenance:'manual'}
    data.invoices.push(invoice)
    for(const item of items)data.invoiceLines.push({id:'invoice-line-'+crypto.randomUUID(),invoiceId,productId:item.productId,variantId:item.variantId,sku:item.sku,description:data.products.find(p=>p.id===item.productId)!.name,quantity:item.quantity,unitPriceMinor:item.unitPriceMinor,discountMinor:0,lineTotalMinor:item.lineTotalMinor})
    return invoice
  })
}
