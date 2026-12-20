import { expandDemo } from './expandDemo'
import { createDemoBusinessData } from './demoData'
import { migrateSharedBusinessData } from '../domain/catalogueMigration'
import type { SharedBusinessData, TenderMethod } from '../types/data'

export function createKiryanaDemo():SharedBusinessData{
  const data=createDemoBusinessData()
  for(const records of Object.values(data))if(Array.isArray(records))records.length=0
  const day=(daysAgo:number)=>{const now=new Date();now.setUTCDate(now.getUTCDate()-daysAgo);return now.toISOString().slice(0,10)}
  const date=day(0),now=date+'T10:00:00.000Z',minor=(n:number)=>n*100
  data.businessProfiles.push({id:'business-kiryana-demo',name:'Mohalla Kiryana Store',businessType:'grocery',countryCode:'PK',baseCurrency:'PKR',snapshotDate:date,provenance:'demo',createdAt:now,updatedAt:now})
  for(const [id,name] of [['flour','Punjab flour wholesaler'],['grocery','City grocery distributor'],['daily','Daily dairy supplier']]){
    data.suppliers.push({id:'k-supplier-'+id,name,openingBalanceMinor:0,provenance:'demo',createdAt:now,updatedAt:now})
  }
  for(const [id,name] of [['nadeem','Nadeem'],['farzana','Farzana'],['irfan','Irfan'],['sadia','Sadia'],['shahid','Shahid'],['hina','Hina']]){
    data.customers.push({id:'k-buyer-'+id,displayName:name,countryCode:'PK',provenance:'demo',createdAt:now,updatedAt:now})
  }
  for(const [id,name,category,price,cost,stock,reorder,supplier] of [
    ['atta','Atta 5 kg bag','Staples',620,565,28,8,'flour'],['rice','Basmati rice 1 kg pack','Staples',295,255,36,10,'flour'],['sugar','Sugar 1 kg pack','Staples',165,148,44,12,'grocery'],
    ['daal','Masoor daal 500 g pack','Staples',160,142,24,6,'grocery'],['oil','Cooking oil 1 L','Cooking',540,501,25,8,'grocery'],['ghee','Ghee 1 kg','Cooking',575,530,20,6,'grocery'],
    ['tea','Tea 190 g pack','Drinks',390,351,22,6,'grocery'],['milk','UHT milk 1 L','Dairy',280,259,32,10,'daily'],['yogurt','Yogurt 500 g cup','Dairy',150,132,12,4,'daily'],
    ['biscuit','Tea biscuits pack','Snacks',60,51,75,20,'grocery'],['chips','Potato chips pack','Snacks',50,41,62,15,'grocery'],['soap','Bath soap bar','Household',125,108,30,8,'grocery'],
    ['detergent','Washing powder 500 g','Household',210,185,26,7,'grocery'],['salt','Salt 800 g pack','Cooking',55,45,19,5,'grocery'],['water','Water 1.5 L bottle','Drinks',90,72,36,10,'grocery'],
    ['eggs','Eggs (6 pack)','Dairy',195,170,14,5,'daily'],['bread','Bread loaf','Dairy',145,125,8,5,'daily'],
    ['chana','Chana 1 kg pack','Staples',350,310,30,8,'grocery'],['besan','Besan 500 g','Staples',190,167,30,7,'flour'],
    ['noodles','Instant noodles','Snacks',75,63,48,12,'grocery'],['juice','Mango juice 250 ml','Drinks',70,57,40,10,'grocery'],
    ['toothpaste','Toothpaste 100 g','Household',240,209,25,6,'grocery'],['shampoo','Shampoo sachet','Household',30,24,80,20,'grocery'],
    ['matches','Matchbox pack','Household',35,28,45,10,'grocery'],['spice','Biryani masala pack','Cooking',140,117,34,9,'grocery']
  ] as const){
    const productId='k-product-'+id
    data.products.push({id:productId,sku:'KIR-'+id.toUpperCase(),name,category,currency:'PKR',sellingPriceMinor:minor(price),purchaseCostMinor:minor(cost),packagingCostMinor:0,deliveryCostMinor:0,otherVariableCostMinor:0,totalVariableCostMinor:minor(cost),openingStock:stock,physicalStock:stock,reservedStock:0,reorderLevel:reorder,active:true,defaultSupplierId:'k-supplier-'+supplier,provenance:'demo',updatedAt:now})
    data.productCostHistory.push({id:'k-cost-'+id,productId,effectiveDate:day(35),purchaseCostMinor:minor(cost),packagingCostMinor:0,deliveryCostMinor:0,otherVariableCostMinor:0,currency:'PKR',source:'demo'})
    data.stockMovements.push({id:'k-opening-'+id,productId,quantity:stock,kind:'adjustment',sourceKey:'opening:'+productId,occurredAt:day(35)+'T08:00:00Z',note:'Opening stock',provenance:'demo'})
  }
  data.orderTenders=[]
  const sales:Array<{buyer?:string;method:TenderMethod;ago:number;items:Array<[string,number]>}>= [
    {buyer:'nadeem',method:'credit',ago:5,items:[['atta',1],['oil',2],['rice',2]]},
    {buyer:'farzana',method:'cash',ago:4,items:[['sugar',2],['milk',2],['tea',1]]},
    {buyer:'irfan',method:'credit',ago:3,items:[['daal',2],['ghee',1],['atta',1]]},
    {method:'cash',ago:3,items:[['bread',2],['milk',2],['eggs',1]]},
    {buyer:'sadia',method:'mobile_wallet',ago:2,items:[['soap',2],['detergent',1],['biscuit',3]]},
    {buyer:'nadeem',method:'cash',ago:1,items:[['rice',1],['salt',1]]},
    {buyer:'shahid',method:'credit',ago:1,items:[['atta',2],['sugar',2],['oil',1]]},
    {buyer:'hina',method:'cash',ago:0,items:[['bread',2],['milk',1],['chips',3],['water',2]]},
    {method:'cash',ago:0,items:[['biscuit',4],['eggs',1],['yogurt',1]]},
    {buyer:'farzana',method:'cash',ago:0,items:[['atta',1],['daal',2],['oil',1]]},
  ]
  sales.forEach((sale,i)=>{
    const orderId='K-SALE-'+(i+1),invoiceId='k-invoice-'+i,customerId=sale.buyer?'k-buyer-'+sale.buyer:undefined,saleDate=day(sale.ago),ts=saleDate+'T11:00:00Z'
    let total=0
    sale.items.forEach(([id,quantity],j)=>{
      const p=data.products.find(p=>p.id==='k-product-'+id)!
      const lineTotal=p.sellingPriceMinor*quantity;total+=lineTotal;p.physicalStock-=quantity
      data.orderItems.push({id:orderId+'-item-'+j,orderId,productId:p.id,quantity,unitPriceMinor:p.sellingPriceMinor,discountMinor:0,lineTotalMinor:lineTotal})
      data.invoiceLines.push({id:invoiceId+'-line-'+j,invoiceId,productId:p.id,description:p.name,quantity,unitPriceMinor:p.sellingPriceMinor,discountMinor:0,lineTotalMinor:lineTotal})
      data.stockMovements.push({id:orderId+'-stock-'+j,productId:p.id,quantity,unitCostMinor:p.purchaseCostMinor,kind:'dispatch',sourceKey:orderId,occurredAt:ts,note:'Shop sale',provenance:'demo'})
    })
    const credit=sale.method==='credit'
    data.orders.push({id:orderId,customerId,channel:'pos',orderDate:saleDate,status:'confirmed',paymentMethod:sale.method,fulfilmentStatus:'delivered',deliveryDate:saleDate,currency:'PKR',discountMinor:0,shippingMinor:0,grossTotalMinor:total,tenderTotalMinor:total,changeDueMinor:0,expectedCourierFeeMinor:0,expectedNetSettlementMinor:total,provenance:'demo',createdAt:ts,updatedAt:ts})
    data.invoices.push({id:invoiceId,orderId,customerId,invoiceNumber:'K-INV-'+(i+1),issueDate:saleDate,dueDate:credit?date:undefined,status:credit?'unpaid':'paid',currency:'PKR',discountMinor:0,shippingMinor:0,manualTaxMinor:0,totalMinor:total,paidMinor:credit?0:total,provenance:'demo'})
    const tid=orderId+'-tender';data.orderTenders!.push({id:tid,orderId,method:sale.method,amountMinor:total,createdAt:ts})
    if(!credit){
      const pid=orderId+'-payment';data.paymentRecords.push({id:pid,payerType:'customer',payerReference:orderId,customerId,paidAt:saleDate,amountMinor:total,currency:'PKR',method:sale.method==='cash'?'cash':'manual',sourceKey:'order:'+orderId+':tender:'+tid,provenance:'demo'})
      data.paymentAllocations.push({id:pid+'-allocation',paymentRecordId:pid,targetType:'invoice',targetId:invoiceId,allocatedMinor:total,currency:'PKR',createdAt:ts})
    }
  })
  // The customer's part payment is linked to the first credit bill.
  const paid=minor(500)
  data.paymentRecords.push({id:'k-udhaar-payment',payerType:'customer',payerReference:'Nadeem',customerId:'k-buyer-nadeem',paidAt:date,amountMinor:paid,currency:'PKR',method:'cash',sourceKey:'k-udhaar-payment',provenance:'demo'})
  data.paymentAllocations.push({id:'k-udhaar-allocation',paymentRecordId:'k-udhaar-payment',targetType:'invoice',targetId:'k-invoice-0',allocatedMinor:paid,currency:'PKR',createdAt:now})
  data.invoices[0].status='partly_paid';data.invoices[0].paidMinor=paid
  data.expenses.push({id:'k-rent',date,category:'rent',description:'Shop rent',amountMinor:minor(12000),currency:'PKR',recurrence:'monthly',status:'planned',provenance:'demo'},{id:'k-electricity',date,category:'utilities',description:'Electricity bill',amountMinor:minor(3500),currency:'PKR',recurrence:'monthly',status:'planned',provenance:'demo'})
  // A received supplier purchase is linked to one bill and one partial cash payment.
  const sugar=data.products.find(p=>p.id==='k-product-sugar')!, received=10, cost=sugar.purchaseCostMinor, locationId='loc-main-shop', supplierId='k-supplier-grocery', purchaseDate=day(2)
  sugar.physicalStock+=received
  data.purchaseOrders=[{id:'k-po-1',poNumber:'K-PO-001',supplierId,locationId,orderDate:purchaseDate,status:'received',currency:'PKR',expectedShippingMinor:0,expectedOtherCostMinor:0,provenance:'demo',createdAt:now,updatedAt:now}]
  data.purchaseOrderLines=[{id:'k-po-line-1',purchaseOrderId:'k-po-1',productId:sugar.id,variantId:'variant-'+sugar.id,orderedQty:received,receivedQty:received,unitCostMinor:cost,discountMinor:0}]
  data.goodsReceipts=[{id:'k-grn-1',grnNumber:'K-GRN-001',purchaseOrderId:'k-po-1',supplierId,locationId,receivedDate:purchaseDate,status:'confirmed',sourceKey:'k-grn-1',provenance:'demo',createdAt:now}]
  data.goodsReceiptLines=[{id:'k-grn-line-1',goodsReceiptId:'k-grn-1',purchaseOrderLineId:'k-po-line-1',productId:sugar.id,variantId:'variant-'+sugar.id,receivedQty:received,damagedQty:0,unitCostMinor:cost,allocatedLandedCostMinor:0,landedUnitCostMinor:cost}]
  data.stockMovements.push({id:'k-grn-stock',productId:sugar.id,quantity:received,kind:'purchase_receipt',unitCostMinor:cost,sourceKey:'k-grn-1',occurredAt:purchaseDate+'T09:00:00Z',note:'Received from supplier',provenance:'demo'})
  data.supplierBills.push({id:'k-bill-1',supplierId,billNumber:'K-BILL-001',issueDate:purchaseDate,dueDate:date,amountMinor:received*cost,currency:'PKR',status:'partly_paid',purchaseOrderId:'k-po-1',goodsReceiptId:'k-grn-1',provenance:'demo',createdAt:now,updatedAt:now})
  data.paymentRecords.push({id:'k-supplier-payment',payerType:'supplier',payerReference:'City grocery distributor',supplierId,paidAt:date,amountMinor:minor(500),currency:'PKR',method:'cash',sourceKey:'k-supplier-payment',provenance:'demo'})
  data.paymentAllocations.push({id:'k-supplier-allocation',paymentRecordId:'k-supplier-payment',targetType:'supplier_bill',targetId:'k-bill-1',allocatedMinor:minor(500),currency:'PKR',createdAt:now})
  const migrated=migrateSharedBusinessData(data).data
  migrated.locations![0].name='Shop counter'
  migrated.locations!.push({...migrated.locations![0],id:'k-stockroom',name:'Back stockroom',kind:'stockroom',isDefault:false})
  for(const variant of migrated.productVariants!)variant.barcode=variant.sku
  return expandDemo(migrated, true)
}
