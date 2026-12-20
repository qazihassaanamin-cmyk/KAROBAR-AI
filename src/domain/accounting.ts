import type { AccountingEntry, AccountingLine, SharedBusinessData } from '../types/data'
import { resolveSaleCost } from './historicalCosts'

export const accounts = [
  ['1000','Cash','Asset'], ['1010','Bank','Asset'], ['1020','Payment clearing','Asset'],
  ['1100','Customer receivables','Asset'], ['1110','Courier receivables','Asset'],
  ['1200','Inventory','Asset'], ['1210','Damaged inventory','Asset'], ['1300','Other assets','Asset'],
  ['2000','Supplier payables','Liability'], ['2010','Goods received not billed','Liability'],
  ['2020','Unclassified receipts','Liability'], ['2100','Sales tax payable','Liability'], ['2200','Other liabilities','Liability'],
  ['3000','Owner capital / opening equity','Equity'], ['3100','Owner drawings','Equity'],
  ['4000','Sales','Income'], ['4010','Sales returns','Income'], ['4100','Other income','Income'], ['4200','FX gain','Income'],
  ['5000','Cost of goods sold','Expense'], ['5100','Operating expenses','Expense'], ['5110','Courier fees','Expense'],
  ['5120','Payment fees','Expense'], ['5130','Inventory losses','Expense'], ['5200','FX loss','Expense'], ['5300','Other expenses','Expense'],
  ['1990','Unclassified payments','Asset']
] as const
export type AccountType = typeof accounts[number][2]
export const accountName = (code: string) => accounts.find(a => a[0] === code)?.[1] ?? code
export const validAccountingDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date
export function checkJournal(entry: Pick<AccountingEntry,'date'|'description'|'lines'>) {
  if (!validAccountingDate(entry.date) || !entry.description.trim()) throw Error('Enter a valid date and description.')
  if (entry.lines.length < 2 || new Set(entry.lines.map(l => l.account)).size < 2) throw Error('Choose at least two different accounts.')
  for (const line of entry.lines) {
    if (!accounts.some(a => a[0] === line.account) || !Number.isSafeInteger(line.debitMinor) || !Number.isSafeInteger(line.creditMinor) || line.debitMinor < 0 || line.creditMinor < 0 || (line.debitMinor > 0) === (line.creditMinor > 0)) throw Error('Each line needs one valid account and one positive debit or credit.')
  }
  const debit = entry.lines.reduce((sum,l) => sum+l.debitMinor,0)
  const credit = entry.lines.reduce((sum,l) => sum+l.creditMinor,0)
  if (!Number.isSafeInteger(debit) || debit <= 0 || debit !== credit) throw Error('Debits and credits must be equal.')
}
export const debit = (account: string, amount: number): AccountingLine => ({account,debitMinor:amount,creditMinor:0})
export const credit = (account: string, amount: number): AccountingLine => ({account,debitMinor:0,creditMinor:amount})
export type AccountingCandidate = Omit<AccountingEntry,'id'|'createdAt'|'reversalOf'> & {sourceKey: string; sourceFingerprint: string; path: string}
export type AccountingReview = {sourceKey: string; description: string; reason: string; path: string}
export function deriveAccounting(data: SharedBusinessData) {
  const candidates: AccountingCandidate[] = [], review: AccountingReview[] = []
  const flag = (sourceKey: string, description: string, reason: string, path: string) => review.push({sourceKey,description,reason,path})
  const add = (sourceKey: string, date: string, description: string, path: string, lines: AccountingLine[]) => {
    const nonzero = lines.filter(l=> l.debitMinor !== 0 || l.creditMinor !== 0)
    if (!nonzero.length) return
    const candidate = {sourceKey,date:date?.slice(0,10),description,path,lines:nonzero,sourceFingerprint:JSON.stringify([date?.slice(0,10),nonzero])}
    try { checkJournal(candidate); candidates.push(candidate) } catch { flag(sourceKey,description,'Missing or invalid accounting amount/date.',path) }
  }
  const orders = new Map(data.orders.map(o=>[o.id,o]))
  const items = new Map(data.orderItems.map(i=>[i.id,i]))
  const products = new Map(data.products.map(p=>[p.id,p]))
  const variants = new Map((data.productVariants ?? []).map(v=>[v.id,v]))
  const eligible = new Set<string>()
  // Only delivered/returned or confirmed POS with actual tenders; unfulfilled orders are not earned sales.
  for (const order of data.orders) {
    const key = 'sale:' + order.id, path='/sales-inventory'
    const tenders = (data.orderTenders ?? []).filter(t=>t.orderId===order.id)
    if (order.status !== 'confirmed' || ['cancelled','failed'].includes(order.fulfilmentStatus)) continue
    const fulfilled = ['delivered','returned'].includes(order.fulfilmentStatus) || (order.channel === 'pos' && tenders.length > 0 && order.fulfilmentStatus === 'dispatched')
    if (!fulfilled) { flag(key,order.id,'Sale not yet verified as delivered or completed at checkout.',path); continue }
    const invoices = data.invoices.filter(i=>i.orderId===order.id && !['cancelled','draft'].includes(i.status))
    if (invoices.length > 1) { flag(key,order.id,'More than one active invoice for this sale.',path); continue }
    const invoice = invoices[0]
    const amount = invoice?.totalMinor ?? order.grossTotalMinor
    const tax = invoice?.manualTaxMinor ?? 0
    if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(tax) || tax < 0 || amount < tax) {flag(key,order.id,'Invalid sale or tax amount.',path);continue}
    eligible.add(order.id)
    const receivable = order.paymentMethod === 'cod' ? '1110' : '1100'
    add(key,order.deliveryDate ?? order.orderDate,`Sale ${order.id}`,path,[debit(receivable,amount),credit('4000',amount-tax),credit('2100',tax)])
    const saleItems = data.orderItems.filter(i=>i.orderId===order.id)
    let cost = 0, costKnown = saleItems.length>0
    for (const item of saleItems) {
      const resolved = resolveSaleCost(products.get(item.productId),item.variantId ? variants.get(item.variantId) : undefined,data.productCostHistory,order.orderDate)
      if (resolved.basis !== 'historical' || !Number.isSafeInteger(item.quantity) || item.quantity<=0) costKnown=false
      cost += resolved.purchaseCostMinor * item.quantity
    }
    if (costKnown) add('cogs:'+order.id,order.deliveryDate ?? order.orderDate,`Stock cost ${order.id}`,path,[debit('5000',cost),credit('1200',cost)])
    else flag('cogs:'+order.id,order.id,'Historical stock cost missing; confirm cost before posting.','/catalogue')
    for (const tender of tenders) if (tender.method !== 'credit') add('tender:'+tender.id,tender.createdAt,`Payment for ${order.id}`,'/pos',[debit(tender.method==='cash'?'1000':'1020',tender.amountMinor),credit(receivable,tender.amountMinor)])
  }
  for (const invoice of data.invoices) {
    if (invoice.orderId || invoice.status==='draft' || invoice.status==='cancelled') continue
    const tax = invoice.manualTaxMinor ?? 0
    add('invoice:'+invoice.id,invoice.issueDate,`Invoice ${invoice.invoiceNumber}`,'/sales-inventory',[debit('1100',invoice.totalMinor),credit('4000',invoice.totalMinor-tax),credit('2100',tax)])
  }
  for (const payment of data.paymentRecords) {
    if (payment.sourceKey?.includes(':tender:') || payment.sourceKey?.startsWith('sale-return:')) continue
    if (payment.currency !== 'PKR' || payment.payerType === 'bank' || payment.payerType === 'courier' || payment.payerType === 'other') {
      flag('payment:'+payment.id,payment.payerReference,'Check the payment source and currency before posting.','/khata'); continue
    }
    const invoice = data.invoices.find(i=>i.id===payment.sourceKey || i.invoiceNumber===payment.payerReference)
    if (payment.payerType === 'customer' && invoice?.orderId && !eligible.has(invoice.orderId)) {flag('payment:'+payment.id,payment.payerReference,'Linked sale is not ready to post.','/khata');continue}
    const sourceAccount = payment.method==='cash' ? '1000' : '1020'
    const party = payment.payerType==='supplier' ? '2000' : invoice?.orderId && orders.get(invoice.orderId)?.paymentMethod==='cod'?'1110':'1100'
    const amount=Math.abs(payment.amountMinor)
    const supplier=payment.payerType==='supplier'
    const reversed=Boolean(payment.reversalOf) || payment.amountMinor<0
    const line = supplier !== reversed ? [debit(party,amount),credit(sourceAccount,amount)] : [debit(sourceAccount,amount),credit(party,amount)]
    add('payment:'+payment.id,payment.paidAt,`Payment ${payment.payerReference}`,'/khata',line)
  }
  // A bank line records actual cash. Unmatched amounts remain in clearing, never guessed as revenue.
  for (const bank of data.bankTransactions) {
    const amount=Math.abs(bank.amountMinor)
    const allocations=data.bankAllocations.filter(a=>a.bankTransactionId===bank.id)
    const allocationTotal=allocations.reduce((sum,a)=>sum+a.allocatedMinor,0)
    if (allocationTotal>amount || allocations.some(a=>!Number.isSafeInteger(a.allocatedMinor)||a.allocatedMinor<0)) {flag('bank:'+bank.id,bank.bankReference,'Bank allocations exceed or invalidate the bank amount.','/settlements');continue}
    if (bank.direction==='credit') {
      const valid=allocations.filter(a=>{const orderId=a.orderId ?? data.courierSettlementLines.find(l=>l.id===a.courierSettlementLineId)?.orderId;return Boolean(orderId && eligible.has(orderId) && orders.get(orderId)?.paymentMethod==='cod')}).reduce((s,a)=>s+a.allocatedMinor,0)
      if(valid<amount) flag('bank-clearing:'+bank.id,bank.bankReference,'Unmatched bank credit needs classification.','/settlements')
      add('bank:'+bank.id,bank.postedAt,`Bank credit ${bank.bankReference}`,'/settlements',[debit('1010',amount),credit('1110',valid),credit('2020',amount-valid)])
    } else add('bank:'+bank.id,bank.postedAt,`Bank debit ${bank.bankReference}`,'/settlements',[debit('1990',amount),credit('1010',amount)])
  }
  for (const line of data.courierSettlementLines) if (line.orderId && eligible.has(line.orderId) && orders.get(line.orderId)?.paymentMethod==='cod') {
    if (line.actualCourierFeeMinor !== undefined && line.actualCourierFeeMinor>0) add('courier-fee:'+line.id,line.settlementDate ?? '',`Courier fee ${line.orderId}`,'/settlements',[debit('5110',line.actualCourierFeeMinor),credit('1110',line.actualCourierFeeMinor)])
    else if (line.expectedNetMinor !== line.reportedNetMinor) flag('courier-fee:'+line.id,line.orderId,'Courier deduction needs evidence.','/settlements')
  }
  for (const receipt of data.goodsReceipts ?? []) {
    const lines=(data.goodsReceiptLines ?? []).filter(l=>l.goodsReceiptId===receipt.id)
    const good=lines.reduce((s,l)=>s+l.receivedQty*l.unitCostMinor,0), damaged=lines.reduce((s,l)=>s+l.damagedQty*l.unitCostMinor,0)
    add('receipt:'+receipt.id,receipt.receivedDate,`Stock received ${receipt.grnNumber}`,'/purchases',[debit('1200',good),debit('1210',damaged),credit('2010',good+damaged)])
  }
  for (const bill of data.supplierBills) {
    if (bill.status==='cancelled') continue
    if (bill.currency!=='PKR') {flag('bill:'+bill.id,bill.billNumber,'Foreign bill needs a recorded PKR conversion.','/fxtrace');continue}
    if (!bill.goodsReceiptId) {flag('bill:'+bill.id,bill.billNumber,'Bill is not linked to received stock; choose the correct expense or asset.','/purchases');continue}
    if (!(data.goodsReceipts??[]).some(r=>r.id===bill.goodsReceiptId)) {flag('bill:'+bill.id,bill.billNumber,'Linked stock receipt missing.','/purchases');continue}
    add('bill:'+bill.id,bill.issueDate,`Supplier bill ${bill.billNumber}`,'/purchases',[debit('2010',bill.amountMinor),credit('2000',bill.amountMinor)])
  }
  for (const land of data.landedCostAllocations ?? []) flag('landed:'+land.id,land.description,'Check whether cost has already been billed; post to inventory or expense once.','/purchases')
  for (const ret of data.purchaseReturns??[]) add('purchase-return:'+ret.id,ret.returnDate,`Return to supplier ${ret.id}`,'/purchases',[debit('2000',ret.totalCreditMinor),credit('1200',ret.totalCreditMinor)])
  for (const ret of data.saleReturns??[]) {
    if (!eligible.has(ret.originalOrderId)||ret.status==='requested') continue
    const order=orders.get(ret.originalOrderId)
    if (ret.refundAmountMinor>0 && ret.status==='refunded') {
      if (ret.refundMethod) add('return:'+ret.id,ret.createdAt,`Refund ${ret.originalOrderId}`,'/pos',[debit('4010',ret.refundAmountMinor),credit(ret.refundMethod==='cash'?'1000':ret.refundMethod==='credit'?'1100':'1020',ret.refundAmountMinor)])
      else flag('return:'+ret.id,ret.originalOrderId,'Confirm refund method and tax treatment.','/pos')
    }
    const item=items.get(ret.originalOrderItemId)
    if (item && ret.inspectionResult==='sellable' && order) {
      const cost=resolveSaleCost(products.get(item.productId),item.variantId?variants.get(item.variantId):undefined,data.productCostHistory,order.orderDate)
      if (cost.basis==='historical') add('restock:'+ret.id,ret.createdAt,`Restock return ${ret.originalOrderId}`,'/pos',[debit('1200',cost.purchaseCostMinor*ret.quantity),credit('5000',cost.purchaseCostMinor*ret.quantity)])
      else flag('restock:'+ret.id,ret.originalOrderId,'Missing original historical stock cost.','/catalogue')
    }
  }
  for (const expense of data.expenses) if (expense.status==='paid') {
    if (expense.category==='supplier'|| (expense.documentKind && expense.documentKind!=='expense')) {flag('expense:'+expense.id,expense.description,'Check for a matching supplier bill or payment to avoid duplication.','/documents');continue}
    add('expense:'+expense.id,expense.date,expense.description,'/cash-flow',[debit(expense.category==='courier_fee'?'5110':expense.category==='payment_fee'?'5120':'5100',expense.amountMinor),credit('1020',expense.amountMinor)])
  }
  for (const invoice of data.exportInvoices) flag('fx-invoice:'+invoice.id,invoice.reference,'Enter invoice-date PKR rate and review any linked local sale before posting.','/fxtrace')
  for (const payout of data.fxPayouts) flag('fx-payout:'+payout.id,payout.bankReference ?? payout.id,'Match actual bank credit and record realized FX separately.','/fxtrace')
  for (const payment of data.importFxPayments??[]) flag('fx-import:'+payment.id,payment.reference,'Confirm PKR principal, fees and existing supplier payment before posting.','/fxtrace')
  for (const adjust of data.ledgerAdjustments) if (!/^(POS credit sale:|Sale return refund:)/.test(adjust.reason)) flag('adjustment:'+adjust.id,adjust.reason,'Review this credit/debit note against posted account balances.','/khata')
  const demoOpening=(data.accountingEntries??[]).some(e=>e.id==='demo-opening-journal'&&!(data.accountingEntries??[]).some(r=>r.reversalOf===e.id))
  for (const customer of data.customers) if(customer.openingBalanceMinor&&!demoOpening) flag('opening-customer:'+customer.id,customer.displayName,'Enter opening receivable if not already included in opening journal.','/khata')
  for (const supplier of data.suppliers) if(supplier.openingBalanceMinor&&!demoOpening) flag('opening-supplier:'+supplier.id,supplier.name,'Enter opening payable if not already included in opening journal.','/khata')
  if(!demoOpening&&data.financialObligations.some(o=>o.id==='opening-cash')) flag('opening-cash','Opening cash','Confirm opening cash and bank balances in an opening journal.','/cash-flow')
  return {candidates,review}
}

export function postedAccounting(data: SharedBusinessData) {
  const entries=data.accountingEntries??[]
  const reversed=new Set(entries.filter(e=>e.reversalOf).map(e=>e.reversalOf))
  const active=new Map(entries.filter(e=>e.sourceKey&&!e.reversalOf&&!reversed.has(e.id)).map(e=>[e.sourceKey!,e]))
  const {candidates,review}=deriveAccounting(data)
  const pending=candidates.filter(candidate=>!active.has(candidate.sourceKey))
  for (const [key,entry] of active) if (!candidates.some(c=>c.sourceKey===key&&c.sourceFingerprint===entry.sourceFingerprint)) review.push({sourceKey:key,description:entry.description,reason:'Source changed after posting. Reverse the original before posting a replacement.',path:'/accounting'})
  return {entries,pending,review,reversed}
}
export function accountingReport(entries: AccountingEntry[], through: string, from = '') {
  const balances=accounts.map(([code,name,type])=>{
    let debits=0,credits=0,opening=0,periodDebit=0,periodCredit=0
    for (const e of entries) if (e.date<=through) for (const l of e.lines) if (l.account===code) {
      debits+=l.debitMinor;credits+=l.creditMinor
      if (from&&e.date<from) opening+=l.debitMinor-l.creditMinor
      else {periodDebit+=l.debitMinor;periodCredit+=l.creditMinor}
    }
    return {code,name,type,debits,credits,opening,periodDebit,periodCredit,balance:debits-credits}
  })
  const sum=(type:AccountType, field:'balance'|'periodDebit'|'periodCredit')=>balances.filter(b=>b.type===type).reduce((s,b)=>s+b[field],0)
  const revenue=sum('Income','periodCredit')-sum('Income','periodDebit'),expenses=sum('Expense','periodDebit')-sum('Expense','periodCredit')
  const assets=sum('Asset','balance'),liabilities=-sum('Liability','balance'),equity=-sum('Equity','balance')-sum('Income','balance')-sum('Expense','balance')
  const debitTotal=balances.reduce((s,b)=>s+Math.max(0,b.balance),0),creditTotal=balances.reduce((s,b)=>s+Math.max(0,-b.balance),0)
  return {balances,revenue,expenses,profit:revenue-expenses,assets,liabilities,equity,debitTotal,creditTotal}
}
