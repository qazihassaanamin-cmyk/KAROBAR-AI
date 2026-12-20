import { expandDemo } from './expandDemo'
import { createJReferenceData } from './jReferenceData'
import { migrateSharedBusinessData } from '../domain/catalogueMigration'

export function createTutorialData() {
  const data = createJReferenceData()
  const now = new Date().toISOString()
  data.businessProfiles[0] = {...data.businessProfiles[0],id:'business-tutorial',name:'Demo clothing shop'}
  data.customers[0].displayName = 'Ahsan'
  data.orders = data.orders.map(order=>order.status==='confirmed'?{...order,fulfilmentStatus:'delivered',deliveryDate:order.orderDate}:order)
  data.profitabilityPlans[0].name = 'Clothing shop plan'
  data.suppliers.push(
    {id:'demo-supplier-lahore',name:'Lahore Fabrics',openingBalanceMinor:0,provenance:'demo',createdAt:now,updatedAt:now},
    {id:'demo-supplier-karachi',name:'Karachi Accessories',openingBalanceMinor:0,provenance:'demo',createdAt:now,updatedAt:now},
  )
  data.customers.push(
    {id:'demo-customer-sara',displayName:'Sara',countryCode:'PK',provenance:'demo',createdAt:now,updatedAt:now},
    {id:'demo-customer-ali',displayName:'Ali',countryCode:'PK',provenance:'demo',createdAt:now,updatedAt:now},
  )
  for(const name of ['Fatima','Usman','Hira','Bilal','Ayesha','Hamza','Zainab','Ahmed','Maryam','Saad']){
    data.customers.push({id:'demo-customer-'+name.toLowerCase(),displayName:name,countryCode:'PK',provenance:'demo',createdAt:now,updatedAt:now})
  }
  data.suppliers.push({id:'demo-supplier-faisalabad',name:'Faisalabad Cotton Traders',openingBalanceMinor:0,provenance:'demo',createdAt:now,updatedAt:now})
  for(const [id,name] of [['lahore','Lahore outlet'],['islamabad','Islamabad outlet']]){
    data.locations!.push({...data.locations![0],id:'demo-store-'+id,name,kind:'shop',isDefault:false})
  }
  const template=data.products[0]
  for(const [id,name,sku,category,price,cost,stock] of [
    ['waistcoat','Men’s waistcoat','DEMO-WAISTCOAT','Men',4500,2300,14],
    ['dupatta','Embroidered dupatta','DEMO-DUPATTA','Women',2200,950,26],
    ['wallet','Leather-look wallet','DEMO-WALLET','Accessories',1600,650,40],
    ['khussa','Traditional khussa','DEMO-KHUSSA','Footwear',3000,1400,24],
    ['shawl','Winter shawl','DEMO-SHAWL','Women',3800,1800,30],
    ['polo','Cotton polo','DEMO-POLO','Men',2400,1100,45],
    ['abaya','Black abaya','DEMO-ABAYA','Women',5500,2900,22],
    ['belt','Classic belt','DEMO-BELT','Accessories',1200,450,50],
    ['kids','Kids festive suit','DEMO-KIDS','Kids',3400,1600,32],
    ['attar','Oud attar','DEMO-ATTAR','Fragrance & Beauty',1900,700,48],
    ['cap','Prayer cap','DEMO-CAP','Accessories',750,250,40],
    ['linen','Linen trousers','DEMO-LINEN','Men',3200,1500,28],
    ['casual','Casual kurti','DEMO-KURTI','Women',2800,1300,35],
    ['sweater','Wool blend sweater','DEMO-SWEATER','Men',4200,1950,22],
    ['handbag','Everyday handbag','DEMO-HANDBAG','Accessories',3600,1700,25],
    ['sandals','Girls sandals','DEMO-GIRLS-SANDAL','Kids',2100,900,30],
    ['vest','Cotton undershirt','DEMO-VEST','Men',850,360,55],
    ['socks','Cotton socks pair','DEMO-SOCKS','Accessories',350,140,80],
  ] as const){
    const productId='tutorial-'+id
    data.products.push({...template,id:productId,name,sku,category,sellingPriceMinor:price*100,purchaseCostMinor:cost*100,totalVariableCostMinor:cost*100+template.packagingCostMinor+template.deliveryCostMinor+template.otherVariableCostMinor,openingStock:stock,physicalStock:stock,reservedStock:0})
    data.productCostHistory.push({...data.productCostHistory[0],id:'cost-'+productId,productId,purchaseCostMinor:cost*100,variantId:undefined})
  }
  // New delivered COD orders awaiting import of the matching courier worksheet.
  for(const [index,productId,customerId,quantity] of [[1,'tutorial-waistcoat','demo-customer-fatima',2],[2,'tutorial-dupatta','demo-customer-hira',1],[3,'tutorial-attar','demo-customer-bilal',3],[4,'tutorial-kids','demo-customer-zainab',2],[5,'tutorial-casual','demo-customer-maryam',1],[6,'tutorial-handbag','demo-customer-sara',2],[7,'tutorial-sweater','demo-customer-ahmed',1],[8,'tutorial-linen','demo-customer-usman',2]] as const){
    const product=data.products.find(p=>p.id===productId)!
    const id='DEMO-COD-'+index, gross=product.sellingPriceMinor*quantity, fee=25000
    product.physicalStock-=quantity
    data.orders.push({...data.orders[0],id,customerId,orderDate:'2026-12-17',deliveryDate:'2026-12-17',grossTotalMinor:gross,expectedCourierFeeMinor:fee,expectedNetSettlementMinor:gross-fee,courierPartner:'Practice Courier',trackingNumber:'DEMO-TRACK-'+index})
    data.orderItems.push({id:'item-'+id,orderId:id,productId,quantity,unitPriceMinor:product.sellingPriceMinor,discountMinor:0,lineTotalMinor:gross})
    data.invoices.push({id:'invoice-'+id,orderId:id,customerId,invoiceNumber:'INV-'+id,issueDate:'2026-12-17',status:'unpaid',currency:'PKR',discountMinor:0,shippingMinor:0,manualTaxMinor:0,totalMinor:gross,paidMinor:0,provenance:'demo'})
    data.invoiceLines.push({id:'line-'+id,invoiceId:'invoice-'+id,productId,description:product.name,quantity,unitPriceMinor:product.sellingPriceMinor,discountMinor:0,lineTotalMinor:gross})
    data.stockMovements.push({id:'opening-'+id,productId,quantity:product.openingStock,kind:'adjustment',sourceKey:'opening-'+productId,occurredAt:'2026-12-17T00:00:00.000Z',provenance:'demo',note:'Opening stock'})
    data.stockMovements.push({id:'dispatch-'+id,productId,quantity,kind:'dispatch',sourceKey:id,occurredAt:'2026-12-17T00:00:00.000Z',provenance:'demo',note:'Delivered demo order'})
  }
  const migrated=migrateSharedBusinessData(data).data
  for(const variant of migrated.productVariants!)variant.barcode=variant.sku
  return expandDemo(migrated, false)
}
