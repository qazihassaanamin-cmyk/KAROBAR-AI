import type { SharedBusinessData } from '../types/data'

export interface RecordCheck {
  level: 'Fix' | 'Review'
  area: string
  record: string
  message: string
  path: string
}

export function checkBusinessRecords(data: SharedBusinessData): RecordCheck[] {
  const issues: RecordCheck[] = []
  const add = (area: string, record: string, message: string, path: string, level: RecordCheck['level'] = 'Fix') => issues.push({ area, record, message, path, level })
  const byId = <T extends {id: string}>(records: T[]) => new Map(records.map(record => [record.id, record]))
  const orders = byId(data.orders), products = byId(data.products), variants = byId(data.productVariants ?? []), locations = byId(data.locations ?? [])
  const invoices = byId(data.invoices), bills = byId(data.supplierBills), payments = byId(data.paymentRecords)
  const bank = byId(data.bankTransactions), courier = byId(data.courierSettlementLines)
  const foreign = byId(data.exportInvoices), payouts = byId(data.fxPayouts), suppliers = byId(data.suppliers)
  const purchases = byId(data.purchaseOrders ?? []), receipts = byId(data.goodsReceipts ?? []), items = byId(data.orderItems)
  const sum = (map: Map<string, number>, key: string, amount: number) => map.set(key, (map.get(key) ?? 0) + amount)
  for (const item of data.orderItems) {
    if (!orders.has(item.orderId) || !products.has(item.productId)) add('Sales', item.id, 'Order or product is missing.', '/sales-inventory')
    if (item.variantId && variants.get(item.variantId)?.productId !== item.productId) add('Stock', item.id, 'Item has the wrong or missing size / variant.', '/catalogue')
  }
  for (const invoice of data.invoices) {
    if (invoice.orderId && !orders.has(invoice.orderId)) add('Invoices', invoice.id, 'Linked sale is missing.', '/sales-inventory')
    if (invoice.paidMinor > invoice.totalMinor) add('Invoices', invoice.id, 'Paid amount is more than the invoice.', '/khata')
  }
  for (const line of data.invoiceLines) if (!invoices.has(line.invoiceId)) add('Invoices', line.id, 'Invoice is missing.', '/sales-inventory')
  for (const tender of data.orderTenders ?? []) if (!orders.has(tender.orderId)) add('Checkout', tender.id, 'Linked sale is missing.', '/pos')
  for (const ret of data.saleReturns ?? []) if (!orders.has(ret.originalOrderId) || items.get(ret.originalOrderItemId)?.orderId !== ret.originalOrderId) add('Returns', ret.id, 'Original sale or item is missing.', '/pos')
  for (const variant of variants.values()) if (!products.has(variant.productId)) add('Stock', variant.id, 'Main product is missing.', '/catalogue')
  for (const stock of data.stockBalances ?? []) {
    if (!locations.has(stock.locationId) || variants.get(stock.variantId)?.productId !== stock.productId) add('Stock', stock.id, 'Product or stock location is missing.', '/catalogue')
    if (stock.onHand < 0 || stock.reserved < 0 || stock.reserved > stock.onHand) add('Stock', stock.id, 'Stock or reserved quantity needs checking.', '/catalogue', 'Review')
  }
  for (const bill of data.supplierBills) if (!suppliers.has(bill.supplierId) || (bill.purchaseOrderId && !purchases.has(bill.purchaseOrderId)) || (bill.goodsReceiptId && !receipts.has(bill.goodsReceiptId))) add('Purchases', bill.id, 'Supplier, purchase or receipt is missing.', '/purchases')
  for (const line of data.purchaseOrderLines ?? []) if (!purchases.has(line.purchaseOrderId) || !variants.has(line.variantId)) add('Purchases', line.id, 'Purchase order or product is missing.', '/purchases')
  for (const line of data.goodsReceiptLines ?? []) if (!receipts.has(line.goodsReceiptId) || !variants.has(line.variantId)) add('Purchases', line.id, 'Stock receipt or product is missing.', '/purchases')
  const paymentUsed = new Map<string, number>(), targetUsed = new Map<string, number>()
  for (const allocation of data.paymentAllocations) {
    const payment = payments.get(allocation.paymentRecordId)
    const target = allocation.targetType === 'invoice' ? invoices.get(allocation.targetId) : bills.get(allocation.targetId)
    if (!payment || !target) add('Payments', allocation.id, 'Payment, invoice or bill is missing.', '/khata')
    else if (payment.currency !== allocation.currency || target.currency !== allocation.currency) add('Payments', allocation.id, 'Payment and bill currencies differ.', '/khata')
    if (!Number.isSafeInteger(allocation.allocatedMinor) || allocation.allocatedMinor <= 0) add('Payments', allocation.id, 'Invalid payment amount.', '/khata')
    else {
      sum(paymentUsed, allocation.paymentRecordId, allocation.allocatedMinor)
      sum(targetUsed, allocation.targetType + ':' + allocation.targetId, allocation.allocatedMinor)
    }
  }
  for (const payment of payments.values()) if ((paymentUsed.get(payment.id) ?? 0) > Math.abs(payment.amountMinor)) add('Payments', payment.id, 'More money assigned than received or paid.', '/khata')
  for (const invoice of invoices.values()) if ((targetUsed.get('invoice:' + invoice.id) ?? 0) > invoice.totalMinor) add('Invoices', invoice.id, 'Payment matches exceed the invoice amount.', '/khata')
  for (const bill of bills.values()) if ((targetUsed.get('supplier_bill:' + bill.id) ?? 0) > bill.amountMinor) add('Purchases', bill.id, 'Payment matches exceed the bill amount.', '/khata')
  const bankUsed = new Map<string, number>(), courierUsed = new Map<string, number>()
  for (const allocation of data.bankAllocations) {
    if (!bank.has(allocation.bankTransactionId) || (allocation.orderId && !orders.has(allocation.orderId)) || (allocation.courierSettlementLineId && !courier.has(allocation.courierSettlementLineId))) add('Bank', allocation.id, 'Bank payment, courier line or sale is missing.', '/settlements')
    sum(bankUsed, allocation.bankTransactionId, allocation.allocatedMinor)
    if (allocation.courierSettlementLineId) sum(courierUsed, allocation.courierSettlementLineId, allocation.allocatedMinor)
  }
  for (const tx of bank.values()) {
    const used = bankUsed.get(tx.id) ?? 0
    if (used > Math.abs(tx.amountMinor)) add('Bank', tx.id, 'Matches exceed the bank payment.', '/settlements')
    else if (tx.direction === 'credit' && used < tx.amountMinor) add('Bank', tx.id, 'Some bank money is not matched here.', '/settlements', 'Review')
  }
  for (const line of courier.values()) {
    if (line.orderId && !orders.has(line.orderId)) add('Courier', line.id, 'Linked order is missing.', '/settlements')
    if ((courierUsed.get(line.id) ?? 0) > line.reportedNetMinor) add('Courier', line.id, 'Bank matches exceed the courier amount.', '/settlements')
  }
  const foreignUsed = new Map<string, number>(), payoutUsed = new Map<string, number>()
  for (const allocation of data.fxPayoutAllocations) {
    const invoice = foreign.get(allocation.exportInvoiceId)
    if (!invoice || !payouts.has(allocation.payoutId)) add('Foreign payments', allocation.id, 'Invoice or payout is missing.', '/fxtrace')
    else if (allocation.currency !== invoice.netPayoutCurrency) add('Foreign payments', allocation.id, 'Invoice and payout currencies differ.', '/fxtrace')
    sum(foreignUsed, allocation.exportInvoiceId, allocation.foreignAmountMinor)
    sum(payoutUsed, allocation.payoutId, allocation.bankCreditMinor)
  }
  for (const invoice of foreign.values()) if ((foreignUsed.get(invoice.id) ?? 0) > invoice.netPayoutMinor) add('Foreign payments', invoice.id, 'Assigned payout exceeds invoice net amount.', '/fxtrace')
  for (const payout of payouts.values()) {
    if (!foreign.has(payout.exportInvoiceId) && !payout.isPooledPayout) add('Foreign payments', payout.id, 'Linked foreign invoice is missing.', '/fxtrace')
    if (payout.bankCreditMinor == null) add('Foreign payments', payout.id, 'Bank credit has not been recorded.', '/fxtrace', 'Review')
    else if ((payoutUsed.get(payout.id) ?? 0) > payout.bankCreditMinor) add('Foreign payments', payout.id, 'Assigned rupees exceed bank credit.', '/fxtrace')
  }
  for(const doc of data.sourceDocuments){
    if(!data.documentBlobs.some(b=>b.documentId===doc.id&&b.id===doc.blobId))add('Documents',doc.name,'Original file is missing.','/documents')
    if((doc.linkedExpenseId&&!data.expenses.some(e=>e.id===doc.linkedExpenseId))||(doc.linkedPaymentRecordId&&!payments.has(doc.linkedPaymentRecordId))||(doc.linkedSupplierBillId&&!bills.has(doc.linkedSupplierBillId))||(doc.linkedPurchaseOrderId&&!purchases.has(doc.linkedPurchaseOrderId))||(doc.linkedGoodsReceiptId&&!receipts.has(doc.linkedGoodsReceiptId))||(doc.linkedInvoiceId&&!invoices.has(doc.linkedInvoiceId))||(doc.linkedOrderId&&!orders.has(doc.linkedOrderId)))add('Documents',doc.name,'Linked record is missing.','/documents')
    if(doc.status!=='verified')add('Documents',doc.name,doc.status==='flagged'?'Document has errors.':'Check and confirm details.','/documents',doc.status==='flagged'?'Fix':'Review')
  }
  return issues.sort((a, b) => a.level.localeCompare(b.level) || a.area.localeCompare(b.area))
}
