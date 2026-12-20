import { buildCashFlowForecast } from './cashFlow'
import { calculateCourierFeeVariances, summariseCourierFeeVariances } from './courierFees'
import { buildPayablesAging, buildReceivablesAging } from './khata'
import { calculateFxBreakdown } from './fxtrace'
import { calculateReconciliationSummary } from './settlement'
import { calculateSkuProfitability } from './skuProfitability'
import { buildShopOverview, type DateRangePreset } from './shopOverview'
import { calculateCustomerRfm, resolveAnalyticsWindow } from './shopAnalytics'
import type { SharedBusinessData } from '../types/data'

export type CopilotToolName =
  | 'sales_summary' | 'top_products' | 'sku_margins' | 'stock_position' | 'reorder_needs'
  | 'customer_segments' | 'receivables_payables' | 'settlement_issues' | 'courier_variance'
  | 'cash_forecast' | 'receipts' | 'fxtrace'

export interface CopilotToolResult {
  tool: CopilotToolName
  facts: Array<{ label: string; value: string }>
  sources: Array<{ label: string; path: string }>
}

export function describeCopilotContext(tools: CopilotToolName[], workspaceAvailable: boolean): string {
  if (tools.length) return `Business context used · ${[...new Set(tools)].join(', ')}`
  return workspaceAvailable ? 'General response · no workspace facts sent' : 'General response · workspace unavailable; no workspace facts sent'
}

const money = (minor: number | null | undefined, currency = 'PKR') =>
  minor === null || minor === undefined || !Number.isFinite(minor)
    ? 'unavailable'
    : `${currency} ${(minor / 100).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const hits = (question: string, expression: RegExp) => expression.test(question)

function salesPreset(question: string): DateRangePreset {
  if (/\b(last|previous) month\b/.test(question)) return 'prev_month'
  if (/\b(this month|month to date|mtd)\b/.test(question)) return 'mtd'
  if (/\b(today|this day)\b/.test(question)) return 'today'
  if (/\b(last 7 days|past week|this week)\b/.test(question)) return '7d'
  if (/\b(all time|ever|since the beginning)\b/.test(question)) return 'all'
  return '30d'
}

function runTool(data: SharedBusinessData, tool: CopilotToolName, question: string): CopilotToolResult {
  const facts: CopilotToolResult['facts'] = []
  const sources: CopilotToolResult['sources'] = []
  const add = (label: string, value: string) => facts.push({ label, value })
  if (tool === 'sales_summary' || tool === 'top_products') {
    const overview = buildShopOverview(data, { preset: salesPreset(question), comparePrevious: false })
    if (tool === 'sales_summary') {
      add('Sales window', `${overview.window.startDate} through ${overview.window.endDate}`)
      add('Net sales', money(overview.kpis.netSalesMinor))
      add('Orders', String(overview.kpis.orderCount))
      add('Gross profit', overview.kpis.costCoveragePercent === 100 ? money(overview.kpis.grossProfitMinor) : 'Unavailable: incomplete cost evidence')
      add('Sales source records', data.orders.filter((order) => order.orderDate >= overview.window.startDate && order.orderDate <= overview.window.endDate).map((order) => order.id).slice(0, 20).join(', ') || 'none')
    } else {
      for (const [index, product] of overview.topByRevenue.slice(0, 10).entries()) {
        add(`Top product ${index + 1}`, `${product.sku} · product ${product.productId} · ${money(product.netRevenueMinor)} net sales · ${product.unitsSold} units`)
      }
      if (!overview.topByRevenue.length) add('Top products', 'No qualifying sales records in the selected window.')
    }
    sources.push({ label: 'Shop Overview', path: '/' })
  } else if (tool === 'sku_margins') {
    const result = calculateSkuProfitability(data)
    const rows = result.rows.slice().sort((a, b) => (b.contributionMarginPercent ?? -Infinity) - (a.contributionMarginPercent ?? -Infinity)).slice(0, 20)
    for (const row of rows) add(`${row.sku} · ${row.variantId ? `variant ${row.variantId}` : `product ${row.productId}`}`, `${row.contributionMarginPercent === null ? 'margin unavailable' : `${row.contributionMarginPercent.toFixed(2)}% margin`} · contribution ${money(row.netContributionMinor)} per unit`)
    if (!rows.length) add('SKU margins', 'No SKU records are available.')
    sources.push({ label: 'Profitability Lab', path: '/profitability' })
  } else if (tool === 'stock_position' || tool === 'reorder_needs') {
    const rows = (data.productVariants ?? []).map((variant) => ({
      id: variant.id, sku: variant.sku, name: variant.displayName,
      onHand: (data.stockBalances ?? []).filter((balance) => balance.variantId === variant.id).reduce((sum, balance) => sum + balance.onHand, 0),
      reserved: (data.stockBalances ?? []).filter((balance) => balance.variantId === variant.id).reduce((sum, balance) => sum + balance.reserved, 0),
      reorder: variant.reorderLevel,
    }))
    const filtered = tool === 'reorder_needs' ? rows.filter((row) => row.onHand - row.reserved <= row.reorder) : rows.slice(0, 30)
    add('Stock records', String(rows.length))
    for (const row of filtered.slice(0, 30)) add(`${row.sku} · variant ${row.id}`, `${row.name}: ${row.onHand} on hand, ${row.reserved} reserved, reorder threshold ${row.reorder}`)
    if (!filtered.length) add(tool === 'reorder_needs' ? 'Reorder needs' : 'Stock position', tool === 'reorder_needs' ? 'No variants currently meet the reorder threshold.' : 'No variant stock records are available.')
    sources.push({ label: 'Product Catalogue', path: '/catalogue' })
  } else if (tool === 'customer_segments') {
    const window = resolveAnalyticsWindow(data, { preset: '90d' })
    const segments = calculateCustomerRfm(data, window)
    add('Segmentation window', `${window.startDate} through ${window.endDate}`)
    for (const row of segments.rows.slice(0, 30)) add(`Customer ${row.customerId}`, `${row.segmentLabel}; ${row.ordersInPeriod} orders; outstanding ${money(row.balanceOutstandingMinor)}; overdue ${money(row.overdueBalanceMinor)}`)
    if (!segments.rows.length) add('Customer segments', 'No customer order history is available to segment.')
    sources.push({ label: 'Analytics & Segments', path: '/analytics' })
  } else if (tool === 'receivables_payables') {
    const asOf = data.businessProfiles[0]?.snapshotDate
    const receivables = buildReceivablesAging(data, asOf)
    const payables = buildPayablesAging(data, asOf)
    add('Receivables by currency', Object.entries(receivables.totalsByCurrency).map(([currency, amount]) => money(amount, currency)).join(' · ') || 'none recorded')
    add('Payables by currency', Object.entries(payables.totalsByCurrency).map(([currency, amount]) => money(amount, currency)).join(' · ') || 'none recorded')
    const rows = [...Object.values(receivables.buckets).flatMap((bucket) => bucket.rows.map((row) => ({ ...row, type: 'receivable' }))), ...Object.values(payables.buckets).flatMap((bucket) => bucket.rows.map((row) => ({ ...row, type: 'payable' })))]
    for (const row of rows.slice(0, 30)) add(`${row.type} ${row.targetId} · party ${row.partyId || 'unlinked'}`, `${row.currency} ${(row.outstandingMinor / 100).toFixed(2)} · ${row.bucket}${row.dueDate ? ` · due ${row.dueDate}` : ''}`)
    sources.push({ label: 'Khata & Aging', path: '/khata' })
  } else if (tool === 'settlement_issues') {
    const summary = calculateReconciliationSummary(data)
    add('Expected settlement', money(summary.expectedMinor))
    add('Courier reported', money(summary.courierReportedMinor))
    add('Bank received', money(summary.bankReceivedMinor))
    add('Courier deductions', money(summary.unexpectedCourierDeductionMinor))
    add('Bank outstanding', money(summary.bankOutstandingMinor))
    for (const issue of data.reconciliationIssues.filter((item) => item.status === 'open').slice(0, 30)) add(`Issue ${issue.id}`, `${issue.type}; order ${issue.orderId ?? 'unlinked'}; line ${issue.courierSettlementLineId ?? 'unlinked'}; ${money(issue.amountMinor)}; source import ${issue.sourceImportId ?? 'not recorded'}`)
    if (!data.reconciliationIssues.length) add('Settlement issues', 'No reconciliation issues are recorded.')
    sources.push({ label: 'Settlement Detective', path: '/settlements' })
  } else if (tool === 'courier_variance') {
    const variances = calculateCourierFeeVariances(data)
    const summary = summariseCourierFeeVariances(variances)
    add('Expected courier fees', money(summary.totalExpectedFeeMinor))
    add('Actual courier fees', summary.totalActualFeeMinor === null ? 'incomplete source data' : money(summary.totalActualFeeMinor))
    add('Fee variance', money(summary.totalVarianceMinor))
    for (const row of variances.filter((item) => item.differenceMinor !== 0 || item.differenceMinor === null).slice(0, 30)) add(`Order ${row.orderId}`, `${row.courierName}; expected ${money(row.expectedFeeMinor)}; actual ${money(row.actualFeeMinor)}; difference ${money(row.differenceMinor)}`)
    sources.push({ label: 'Settlement Detective', path: '/settlements' })
  } else if (tool === 'cash_forecast') {
    const startDate = data.businessProfiles[0]?.snapshotDate
    if (!startDate) add('Cash forecast', 'Unavailable: no business profile snapshot date is recorded.')
    else {
      const forecast = buildCashFlowForecast(data, { startDate, horizonDays: 90 })
      add('Forecast window', `${startDate} through ${forecast.days.at(-1)?.date ?? startDate}`)
      add('Opening cash', money(forecast.openingMinor))
      add('Expected incoming', money(forecast.incomingMinor))
      add('Planned outgoing', money(forecast.outgoingMinor))
      add('Forecast closing cash', money(forecast.closingMinor))
      add('First low / negative dates', `${forecast.firstLowBalanceDate ?? 'none'} / ${forecast.firstNegativeDate ?? 'none'}`)
      for (const event of forecast.events.slice(0, 20)) add(`Cash event ${event.id}`, `${event.date} · ${event.kind} · ${money(event.amountMinor)} · source ${event.sourceId}`)
    }
    sources.push({ label: 'Cash Flow Radar', path: '/cash-flow' })
  } else if (tool === 'receipts') {
    const docs = data.sourceDocuments
    add('Receipt/document counts', `${docs.length} total; ${docs.filter((doc) => doc.status === 'verified').length} verified; ${docs.filter((doc) => doc.status === 'needs_review').length} needs review; ${docs.filter((doc) => doc.status === 'flagged').length} flagged`)
    for (const doc of docs.filter((item) => item.status !== 'verified').slice(0, 30)) add(`Document ${doc.id}`, `${doc.kind}; ${doc.status}; linked expense ${doc.linkedExpenseId ?? 'none'}, bill ${doc.linkedSupplierBillId ?? 'none'}, payment ${doc.linkedPaymentRecordId ?? 'none'}`)
    sources.push({ label: 'Document Verification', path: '/documents' })
  } else {
    const invoices = data.exportInvoices
    add('FXTRACE invoices', String(invoices.length))
    for (const invoice of invoices.slice(0, 30)) {
      const payout = data.fxPayouts.find((row) => row.exportInvoiceId === invoice.id)
      const calculation = calculateFxBreakdown({ invoiceCurrency: invoice.invoiceCurrency, invoiceAmountMinor: invoice.invoiceAmountMinor, providerFeeMinor: invoice.providerFeeMinor, platformFeeMinor: invoice.platformFeeMinor, transferFeeMinor: invoice.transferFeeMinor, conversionFeeMinor: invoice.conversionFeeMinor, otherFeeMinor: invoice.otherFeeMinor, appliedExchangeRateMinorPerUnit: invoice.appliedExchangeRateMinorPerUnit, bankCreditMinor: payout?.bankCreditMinor, benchmarkRateMinorPerUnit: payout?.benchmarkRateMinorPerUnit })
      const result = calculation.valid ? calculation.calculation : null
      add(`FX invoice ${invoice.id}`, `${result ? `gross ${(result.grossForeignMinor / 100).toFixed(2)} ${invoice.invoiceCurrency}; fees ${(result.totalForeignFeesMinor / 100).toFixed(2)} ${invoice.invoiceCurrency}; net ${(result.netForeignPayoutMinor / 100).toFixed(2)} ${invoice.invoiceCurrency}` : 'calculation unavailable'}; bank credit ${payout?.bankCreditMinor === undefined ? 'unrecorded' : money(payout.bankCreditMinor)}; benchmark difference ${result?.fxDifferenceVsBenchmarkMinor === null || !result ? 'unavailable' : money(result.fxDifferenceVsBenchmarkMinor)}; source invoice ${invoice.id}; payout ${payout?.id ?? 'not recorded'}`)
    }
    if (!invoices.length) add('FXTRACE', 'No export invoices are recorded.')
    sources.push({ label: 'FXTRACE', path: '/fxtrace' })
  }
  return { tool, facts, sources }
}

const TOOL_RULES: Array<[CopilotToolName, RegExp]> = [
  ['receipts', /receipt|document|bill scan|verification queue/],
  ['fxtrace', /fxtrace|foreign exchange|export invoice|payout|exchange rate|fx\b|\busd\b|\beur\b|\bgbp\b|\baed\b/],
  ['settlement_issues', /settlement|reconcil|bank credit|discrepanc|courier report/],
  ['courier_variance', /courier fee|delivery fee|courier charge|fee variance/],
  ['cash_forecast', /cash flow|cash forecast|runway|cash balance|cash short|cash low/],
  ['receivables_payables', /receivable|payable|khata|aging|who owes|customer balance|supplier balance/],
  ['customer_segments', /customer segment|rfm|at risk customer|vip customer|customer group/],
  ['reorder_needs', /reorder|restock|need to buy|low stock/],
  ['stock_position', /stock|inventory|on hand|available units/],
  ['sku_margins', /margin|profit per sku|sku profit|unit economics/],
  ['top_products', /top product|best seller|best-selling|most sold/],
  ['sales_summary', /sales|revenue|orders|how much did we sell/],
]

export function selectCopilotTools(question: string): CopilotToolName[] {
  const selected = TOOL_RULES.filter(([, pattern]) => hits(question, pattern)).map(([name]) => name)
  return selected.slice(0, 3)
}

export function executeCopilotTools(data: SharedBusinessData, question: string): CopilotToolResult[] {
  return selectCopilotTools(question).map((tool) => {
    try { return runTool(data, tool, question.toLowerCase()) }
    catch { return { tool, facts: [{ label: `${tool} tool status`, value: 'Calculation unavailable because required workspace records are incomplete or invalid.' }], sources: [] } }
  })
}

export function buildWorkspaceCopilotContext(data: SharedBusinessData): Array<{label:string;value:string}> {
  const profile=data.businessProfiles[0]
  const facts: Array<{label:string;value:string}>=[]
  const add=(label:string,value:string)=>facts.push({label,value})
  add('Active business', profile?.name || 'Unavailable')
  add('Business type', profile?.businessType || 'Unspecified')
  add('Workspace', profile?.provenance === 'demo' ? 'Fictional demo shop' : profile ? 'Real local shop' : 'No business profile')
  add('Default currency', profile?.baseCurrency || 'PKR')
  add('Snapshot date', profile?.snapshotDate || 'Unavailable')
  add('Record counts', `${data.orders.length} orders · ${data.invoices.length} invoices · ${data.products.length} products · ${data.expenses.length} expenses · ${data.customers.length} customers · ${data.suppliers.length} suppliers`)
  for(const [label,preset] of [['Today','today'],['This week','7d'],['This month','mtd'],['All time','all']] as const){
    const overview=buildShopOverview(data,{preset,comparePrevious:true})
    add(`${label} net sales`,money(overview.kpis.netSalesMinor))
    add(`${label} gross profit`,overview.kpis.costCoveragePercent===100?money(overview.kpis.grossProfitMinor):'Unavailable: incomplete cost evidence')
    add(`${label} orders`,String(overview.kpis.orderCount))
  }
  const low=(data.productVariants??[]).filter((variant)=>variant.active&&variant.physicalStock<=variant.reorderLevel)
  add('Low stock variants',low.length?low.slice(0,20).map((variant)=>`${variant.sku}: ${variant.physicalStock}/${variant.reorderLevel}`).join('; '):'None')
  const receivables=buildReceivablesAging(data,profile?.snapshotDate)
  const payables=buildPayablesAging(data,profile?.snapshotDate)
  add('Receivables by currency',Object.entries(receivables.totalsByCurrency).map(([currency,amount])=>money(amount,currency)).join(' · ')||'none')
  add('Payables by currency',Object.entries(payables.totalsByCurrency).map(([currency,amount])=>money(amount,currency)).join(' · ')||'none')
  const settlement=calculateReconciliationSummary(data)
  add('Settlement expected',money(settlement.expectedMinor))
  add('Settlement courier reported',money(settlement.courierReportedMinor))
  add('Settlement bank received',money(settlement.bankReceivedMinor))
  add('Settlement outstanding',money(settlement.bankOutstandingMinor))
  add('Open reconciliation issues',String(data.reconciliationIssues.filter((issue)=>issue.status==='open').length))
  return facts
}

