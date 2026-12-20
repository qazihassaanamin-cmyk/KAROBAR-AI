import type { SharedBusinessData } from '../types/data'
import { KAROBAR_SCORE_METHOD_VERSION } from './shopFinanceIntegration'

export const READINESS_WEIGHTS = {
  settlement: 25,
  cashReserve: 25,
  profitability: 20,
  receivables: 15,
  recordCompleteness: 15,
} as const

export type ReadinessCategoryId = keyof typeof READINESS_WEIGHTS
export type ReadinessStatus = 'strong' | 'developing' | 'needs_attention' | 'unavailable'

export interface ReadinessComponent {
  id: ReadinessCategoryId
  label: string
  weight: number
  appliedWeightPercent: number | null
  score: number | null
  status: ReadinessStatus
  explanation: string
  evidence: string[]
  improvement: string
}

export interface ReadinessResult {
  methodologyVersion: string
  score: number | null
  validCategoryCount: number
  requiredCategoryCount: number
  availableWeight: number
  components: ReadinessComponent[]
}

const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value))
const amount = (value: number) => Number.isFinite(value) && value > 0 ? value : 0

function component(
  id: ReadinessCategoryId,
  score: number | null,
  explanation: string,
  evidence: string[],
  improvement: string,
): ReadinessComponent {
  const status: ReadinessStatus = score === null
    ? 'unavailable'
    : score >= 75 ? 'strong' : score >= 50 ? 'developing' : 'needs_attention'
  return { id, label: labels[id], weight: READINESS_WEIGHTS[id], appliedWeightPercent: null, score, status, explanation, evidence, improvement }
}

const labels: Record<ReadinessCategoryId, string> = {
  settlement: 'Settlement reconciliation',
  cashReserve: 'Cash reserve strength',
  profitability: 'Profitability',
  receivables: 'Receivables health',
  recordCompleteness: 'Financial record completeness',
}

function settlementComponent(data: SharedBusinessData): ReadinessComponent {
  const dispatchedOrderIds = new Set(data.orders.filter((order) => order.paymentMethod === 'cod' && order.status === 'confirmed' && ['dispatched','delivered'].includes(order.fulfilmentStatus)).map((order) => order.id))
  const expected = data.orders.filter((order) => dispatchedOrderIds.has(order.id)).reduce((sum, order) => sum + amount(order.expectedNetSettlementMinor), 0)
  const relevantCourierLines = data.courierSettlementLines.filter((line) => line.orderId && dispatchedOrderIds.has(line.orderId))
  const relevantCourierIds = new Set(relevantCourierLines.map((line) => line.id))
  const courierReported = relevantCourierLines.reduce((sum, line) => sum + amount(line.reportedNetMinor), 0)
  const bankCredits = data.bankTransactions.filter((transaction) => transaction.direction === 'credit' && transaction.currency === 'PKR')
  const bankIds = new Set(bankCredits.map((transaction) => transaction.id))
  const allocatedByTransaction = new Map<string, number>()
  data.bankAllocations.filter((allocation) => allocation.currency === 'PKR' && bankIds.has(allocation.bankTransactionId) && (Boolean(allocation.orderId && dispatchedOrderIds.has(allocation.orderId)) || Boolean(allocation.courierSettlementLineId && relevantCourierIds.has(allocation.courierSettlementLineId)))).forEach((allocation) => {
    allocatedByTransaction.set(allocation.bankTransactionId, (allocatedByTransaction.get(allocation.bankTransactionId) ?? 0) + amount(allocation.allocatedMinor))
  })
  const allocated = bankCredits.reduce((sum, transaction) => sum + Math.min(amount(transaction.amountMinor), allocatedByTransaction.get(transaction.id) ?? 0), 0)
  if (expected <= 0 || courierReported <= 0 || bankIds.size === 0) {
    const missing = [expected <= 0 && 'order settlement expectations', courierReported <= 0 && 'courier settlement reports', bankIds.size === 0 && 'bank credits']
      .filter(Boolean).join(', ')
    return component('settlement', null, `Unavailable: add ${missing} to compare all three settlement stages.`, [], 'Record order expectations, courier reports and matching PKR bank credits.')
  }
  const score = clamp(allocated / expected * 100)
  const gap = Math.max(0, expected - allocated)
  return component(
    'settlement', score,
    `Score is the share of expected order settlements with matching bank allocations (${(score).toFixed(1)}%).`,
    [`Expected ${formatPkr(expected)}; courier reported ${formatPkr(courierReported)}; bank allocations ${formatPkr(allocated)}.`, gap > 0 ? `${formatPkr(gap)} of expected settlement value is not yet allocated to bank credits.` : 'Recorded expected settlement value is fully allocated.',
      `${data.reconciliationIssues.filter((issue) => issue.status === 'open').length} open reconciliation issue(s).`],
    gap > 0 ? 'Review outstanding courier deductions and bank allocations; attach a reference for each resolved difference.' : 'Keep importing each courier report and bank credit, then reconcile them promptly.',
  )
}

function cashReserveComponent(data: SharedBusinessData): ReadinessComponent {
  const opening = data.financialObligations.find((item) => item.id === 'opening-cash' && item.status === 'received' && item.currency === 'PKR')
  const cash = amount(opening?.amountMinor ?? 0)
  const expenseRecords = data.expenses
    .filter((expense) => expense.currency === 'PKR' && expense.recurrence === 'monthly' && ['rent', 'salaries', 'utilities', 'other_fixed'].includes(expense.category))
    .reduce((sum, expense) => sum + amount(expense.amountMinor), 0)
  const plan = data.profitabilityPlans.find((item) => item.monthlyFixedCostMinor > 0)
  const monthlyFixedExpenses = expenseRecords > 0 ? expenseRecords : amount(plan?.monthlyFixedCostMinor ?? 0)
  if (!opening || !Number.isFinite(opening.amountMinor) || monthlyFixedExpenses <= 0) {
    const reason = !opening ? 'no actual opening cash balance' : !Number.isFinite(opening.amountMinor) ? 'the opening cash amount is invalid' : 'no positive monthly fixed-expense baseline'
    return component('cashReserve', null, `Unavailable: ${reason} is recorded.`, [], 'Record a valid actual cash/bank opening balance and monthly fixed expenses to estimate reserve coverage.')
  }
  const months = cash / monthlyFixedExpenses
  const score = clamp(months / 3 * 100)
  return component('cashReserve', score,
    `Recorded cash covers ${months.toFixed(2)} month(s) of fixed expenses; 3 months is the reference point for this indicator.`,
    [`Recorded opening cash: ${formatPkr(cash)}.`, `Monthly fixed-expense baseline: ${formatPkr(monthlyFixedExpenses)}.`, 'This uses locally recorded figures and is not a bank verification or liquidity guarantee.'],
    months < 3 ? 'Update cash balances and map upcoming receipts/expenses; consider building a reserve toward three months of fixed costs.' : 'Keep the opening cash figure current and maintain a dated cash plan.',
  )
}

function profitabilityComponent(data: SharedBusinessData): ReadinessComponent {
  const activeProducts = data.products.filter((product) => product.active)
  const products = activeProducts.filter((product) => product.currency === 'PKR' && Number.isFinite(product.sellingPriceMinor) && product.sellingPriceMinor > 0 && [product.purchaseCostMinor, product.packagingCostMinor, product.deliveryCostMinor, product.otherVariableCostMinor].every((cost) => Number.isFinite(cost) && cost >= 0))
  const omittedCount = activeProducts.length - products.length
  if (!products.length) {
    return component('profitability', null, 'Unavailable: no active product has a valid PKR selling price and recorded variable costs.', [], 'Add active products with current selling prices and unit purchase, packaging, delivery and other variable costs.')
  }
  const margins = products.map((product) => {
    const variable = product.purchaseCostMinor + product.packagingCostMinor + product.deliveryCostMinor + product.otherVariableCostMinor
    return (product.sellingPriceMinor - variable) / product.sellingPriceMinor
  })
  const averageMargin = margins.reduce((sum, value) => sum + value, 0) / margins.length
  const score = clamp(averageMargin / 0.5 * 100)
  const positiveCount = margins.filter((margin) => margin > 0).length
  return component('profitability', score,
    `Average recorded product contribution margin is ${(averageMargin * 100).toFixed(1)}%; the indicator scales from 0 at break-even/negative margin to 100 at 50% margin.`,
    [`${positiveCount} of ${products.length} active product(s) with complete valid cost records have positive contribution.`, `Average contribution margin: ${(averageMargin * 100).toFixed(1)}%.`, ...(omittedCount ? [`${omittedCount} active product(s) omitted because price, currency or cost data is invalid/missing.`] : []), 'Uses current product prices and recorded variable costs; excludes unrecorded discounts, fees, returns and taxes.'],
    omittedCount ? 'Complete valid PKR selling price and unit cost fields for omitted active products; then review margins after discounts, fees and returns.' : positiveCount < products.length ? 'Review products with zero or negative contribution and update any missing or changed unit costs.' : 'Keep product costs current and review margins after delivery fees, discounts and returns.',
  )
}

function receivablesComponent(data: SharedBusinessData): ReadinessComponent {
  const invoiceReceivables = data.invoices.filter((invoice) => invoice.currency === 'PKR' && !['draft', 'cancelled', 'paid'].includes(invoice.status) && amount(invoice.totalMinor - invoice.paidMinor) > 0 && (Boolean(invoice.dueDate) || invoice.status === 'overdue'))
  const invoiceReferences = new Set(invoiceReceivables.flatMap((invoice) => [invoice.id, invoice.orderId].filter((value): value is string => Boolean(value))))
  const obligationReceivables = data.financialObligations.filter((item) => item.kind === 'other_receivable' && item.id !== 'opening-cash' && item.currency === 'PKR' && item.status !== 'received' && amount(item.amountMinor) > 0 && !invoiceReferences.has(item.sourceKey ?? ''))
  if (!invoiceReceivables.length && !obligationReceivables.length) {
    return component('receivables', null, 'Unavailable: there are no recorded invoices or scheduled receivables to assess.', [], 'Record invoices and expected receipts with amounts, due dates and payment status.')
  }
  const snapshotDate = data.businessProfiles[0]?.snapshotDate ?? ''
  const invoiceTotal = invoiceReceivables.reduce((sum, invoice) => sum + amount(invoice.totalMinor - invoice.paidMinor), 0)
  const invoiceOverdue = invoiceReceivables.filter((invoice) => invoice.status === 'overdue' || (invoice.dueDate && invoice.dueDate < snapshotDate && invoice.paidMinor < invoice.totalMinor))
    .reduce((sum, invoice) => sum + amount(invoice.totalMinor - invoice.paidMinor), 0)
  const obligationTotal = obligationReceivables.reduce((sum, item) => sum + amount(item.amountMinor), 0)
  const obligationOverdue = obligationReceivables.filter((item) => item.status === 'overdue' || (item.dueDate < snapshotDate && item.status !== 'received'))
    .reduce((sum, item) => sum + (item.status === 'received' ? 0 : amount(item.amountMinor)), 0)
  const total = invoiceTotal + obligationTotal
  const overdue = invoiceOverdue + obligationOverdue
  const score = total > 0 ? clamp((total - overdue) / total * 100) : null
  if (score === null) return component('receivables', null, 'Unavailable: recorded receivables have no positive balance to assess.', [], 'Add amounts and due dates to open invoices or scheduled receivables.')
  return component('receivables', score,
    `${formatPkr(overdue)} of ${formatPkr(total)} recorded receivables are overdue as of the business snapshot date.`,
    [`${invoiceReceivables.length} invoice(s) and ${obligationReceivables.length} scheduled receivable(s) considered.`, `${(score).toFixed(1)}% of recorded receivable value is not overdue.`, 'This is record-based; it does not confirm whether a customer will pay.'],
    overdue > 0 ? 'Contact customers about overdue balances and update receipt dates/status when payment is confirmed.' : 'Keep due dates and payment status current; follow up before expected receipt dates pass.',
  )
}

function completenessComponent(data: SharedBusinessData): ReadinessComponent {
  if (!data.businessProfiles.length) return component('recordCompleteness', null, 'Unavailable: create a business profile before assessing records.', [], 'Create or load a business profile, then add core financial records.')
  const checks = [
    { label: 'Active products with recorded prices and costs', complete: data.products.some((product) => product.active && product.sellingPriceMinor > 0 && [product.purchaseCostMinor, product.packagingCostMinor, product.deliveryCostMinor, product.otherVariableCostMinor].every((cost) => Number.isFinite(cost) && cost >= 0)) },
    { label: 'Orders and order items', complete: data.orders.length > 0 && data.orderItems.length > 0 },
    { label: 'Courier settlement reports', complete: data.courierSettlementLines.length > 0 },
    { label: 'PKR bank credits', complete: data.bankTransactions.some((item) => item.currency === 'PKR' && item.direction === 'credit') },
    { label: 'Monthly fixed expenses', complete: data.profitabilityPlans.some((item) => item.monthlyFixedCostMinor > 0) || data.expenses.some((item) => item.recurrence === 'monthly' && ['rent', 'salaries', 'utilities', 'other_fixed'].includes(item.category)) },
    { label: 'Invoices or scheduled receivables', complete: data.invoices.length > 0 || data.financialObligations.some((item) => item.kind === 'other_receivable' && item.id !== 'opening-cash') },
  ]
  const completed = checks.filter((check) => check.complete).length
  const missing = checks.filter((check) => !check.complete).map((check) => check.label)
  return component('recordCompleteness', completed / checks.length * 100,
    `${completed} of ${checks.length} core record groups are present.`,
    [`Present: ${completed ? checks.filter((check) => check.complete).map((check) => check.label).join('; ') : 'none yet'}.`, missing.length ? `Missing: ${missing.join('; ')}.` : 'No core record groups are missing.'],
    missing.length ? `Add or complete: ${missing.join(', ').toLowerCase()}.` : 'Keep records up to date and reconcile new transactions as they occur.',
  )
}

function formatPkr(minor: number): string {
  return new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 }).format(minor / 100)
}

export function calculateReadinessScore(data: SharedBusinessData, requiredCategoryCount = 3): ReadinessResult {
  const components = [
    settlementComponent(data),
    cashReserveComponent(data),
    profitabilityComponent(data),
    receivablesComponent(data),
    completenessComponent(data),
  ]
  const valid = components.filter((item) => item.score !== null)
  const availableWeight = valid.reduce((sum, item) => sum + item.weight, 0)
  const ready = valid.length >= requiredCategoryCount && availableWeight > 0
  const scoredComponents = components.map((item) => ({
    ...item,
    appliedWeightPercent: ready && item.score !== null ? item.weight / availableWeight * 100 : null,
  }))
  const score = ready
    ? Math.round(valid.reduce((sum, item) => sum + item.score! * item.weight, 0) / availableWeight)
    : null
  return { methodologyVersion: KAROBAR_SCORE_METHOD_VERSION, score, validCategoryCount: valid.length, requiredCategoryCount, availableWeight, components: scoredComponents }
}

