import { buildCashFlowForecast, type CashFlowForecast, type CashFlowEvent } from './cashFlow'
import { calculateProfitability, type ProfitabilityResult } from './profitability'
import { calculateReadinessScore, type ReadinessResult } from './readinessScore'
import { calculateReconciliationSummary, type ReconciliationSummary } from './settlement'
import type { SharedBusinessData } from '../types/data'

export type CopilotTopic = 'settlement' | 'cashflow' | 'profitability' | 'readiness'

export interface SettlementCopilotContext {
  expectedMinor: number
  courierReportedMinor: number
  bankReceivedMinor: number
  unexpectedCourierDeductionMinor: number
  bankOutstandingMinor: number
  openIssueCount: number
}

export interface CashflowCopilotContext {
  openingMinor: number
  incomingMinor: number
  outgoingMinor: number
  closingMinor: number
  firstLowBalanceDate: string | null
  firstNegativeDate: string | null
  eventCount: number
}

export interface ProfitabilityCopilotContext {
  weightedSellingPriceMinor: number
  weightedVariableCostMinor: number
  weightedContributionMinor: number
  contributionMarginPercent: number | null
  breakEvenEquivalentUnits: number | null
  targetProfitWholeUnits: number | null
  issueCount: number
}

export interface ReadinessCopilotContext {
  score: number | null
  components: Array<{ id: string; score: number | null; status: string }>
}

export type CopilotContext =
  | { topic: 'settlement'; summary: SettlementCopilotContext }
  | { topic: 'cashflow'; summary: CashflowCopilotContext }
  | { topic: 'profitability'; summary: ProfitabilityCopilotContext }
  | { topic: 'readiness'; summary: ReadinessCopilotContext }

export interface CommandCentreSummary {
  dispatchedSales: { grossMinor: number; orderCount: number }
  settlement: (ReconciliationSummary & { openIssueCount: number }) | null
  cashFlow: CashFlowForecast | null
  upcomingEvents: CashFlowEvent[]
  stockWarnings: Array<{ id: string; name: string; physicalStock: number; reorderLevel: number }>
  profitability: ProfitabilityResult | null
  readiness: ReadinessResult | null
  fxTrace: { invoiceCount: number; pendingBankCreditCount: number }
}

const fixedExpenseCategories = new Set(['rent', 'salaries', 'utilities', 'other_fixed'])

function calculateSharedProfitability(data: SharedBusinessData): ProfitabilityResult | null {
  const plan = data.profitabilityPlans[0]
  if (!plan) return null

  const savedMix = plan.exactWholeProductMix
  const mixTotal = savedMix.reduce((sum, item) => sum + item.quantity, 0)
  if (!savedMix.length || mixTotal <= 0) return null
  const mixByProduct = new Map(savedMix.map((item) => [item.productId, item.quantity]))
  const products = data.products.filter((product) => product.active).map((product) => {
    const quantity = mixByProduct.get(product.id) ?? 0
    return {
      id: product.id,
      name: product.name,
      sellingPriceMinor: product.sellingPriceMinor,
      discountMinor: 0,
      purchaseCostMinor: product.purchaseCostMinor,
      packagingCostMinor: product.packagingCostMinor,
      deliveryCostMinor: product.deliveryCostMinor,
      paymentFeeMinor: 0,
      otherVariableCostMinor: product.otherVariableCostMinor,
      mixPercent: quantity / mixTotal * 100,
      included: quantity > 0,
    }
  })
  const fixedExpenses = data.expenses.filter((expense) => fixedExpenseCategories.has(expense.category))
  if (!fixedExpenses.length || !products.some((product) => product.included)) return null
  const monthlyFixedCostMinor = fixedExpenses
    .reduce((sum, expense) => sum + expense.amountMinor, 0)

  return calculateProfitability({
    products,
    monthlyFixedCostMinor,
    targetProfitMinor: plan.targetOperatingProfitMinor,
    plannedMonthlyUnits: mixTotal,
  })
}

export function calculateCommandCentreSummary(data: SharedBusinessData): CommandCentreSummary {
  const dispatchedOrders = data.orders.filter((order) => order.status === 'dispatched')
  const hasSettlementRecords = data.orders.length > 0 || data.courierSettlementLines.length > 0 || data.bankTransactions.length > 0
  const settlement = hasSettlementRecords
    ? {
      ...calculateReconciliationSummary(data),
      openIssueCount: data.reconciliationIssues.filter((issue) => issue.status === 'open').length,
    }
    : null

  const snapshotDate = data.businessProfiles[0]?.snapshotDate
  const hasOpeningBalance = data.financialObligations.some((item) =>
    item.id === 'opening-cash' && item.status === 'received' && item.currency === 'PKR',
  )
  const hasHistoricalPayments = Boolean(snapshotDate && data.paymentRecords.some((payment) =>
    payment.currency === 'PKR' && payment.paidAt < snapshotDate,
  ))
  const cashFlow = snapshotDate && (hasOpeningBalance || hasHistoricalPayments)
    ? buildCashFlowForecast(data, { startDate: snapshotDate, horizonDays: 30 })
    : null

  const upcomingEvents = cashFlow
    ? cashFlow.events.slice(0, 5)
    : []
  const bankCreditedInvoiceIds = new Set(data.fxPayouts
    .filter((payout) => typeof payout.bankCreditMinor === 'number')
    .map((payout) => payout.exportInvoiceId))

  return {
    dispatchedSales: {
      grossMinor: dispatchedOrders.reduce((sum, order) => sum + order.grossTotalMinor, 0),
      orderCount: dispatchedOrders.length,
    },
    settlement,
    cashFlow,
    upcomingEvents,
    stockWarnings: data.products
      .filter((product) => product.physicalStock <= product.reorderLevel)
      .map(({ id, name, physicalStock, reorderLevel }) => ({ id, name, physicalStock, reorderLevel })),
    profitability: calculateSharedProfitability(data),
    readiness: data.businessProfiles.length ? calculateReadinessScore(data) : null,
    fxTrace: {
      invoiceCount: data.exportInvoices.length,
      pendingBankCreditCount: data.exportInvoices.filter((invoice) => !bankCreditedInvoiceIds.has(invoice.id)).length,
    },
  }
}

export function buildCopilotContext(summary: CommandCentreSummary, topic: CopilotTopic): CopilotContext | null {
  if (topic === 'settlement') {
    if (!summary.settlement) return null
    const settlement = summary.settlement
    return {
      topic,
      summary: {
        expectedMinor: settlement.expectedMinor,
        courierReportedMinor: settlement.courierReportedMinor,
        bankReceivedMinor: settlement.bankReceivedMinor,
        unexpectedCourierDeductionMinor: settlement.unexpectedCourierDeductionMinor,
        bankOutstandingMinor: settlement.bankOutstandingMinor,
        openIssueCount: settlement.openIssueCount,
      },
    }
  }

  if (topic === 'cashflow') {
    if (!summary.cashFlow) return null
    const cashFlow = summary.cashFlow
    return {
      topic,
      summary: {
        openingMinor: cashFlow.openingMinor,
        incomingMinor: cashFlow.incomingMinor,
        outgoingMinor: cashFlow.outgoingMinor,
        closingMinor: cashFlow.closingMinor,
        firstLowBalanceDate: cashFlow.firstLowBalanceDate ?? null,
        firstNegativeDate: cashFlow.firstNegativeDate ?? null,
        eventCount: cashFlow.events.length,
      },
    }
  }

  if (topic === 'profitability') {
    if (!summary.profitability) return null
    const profitability = summary.profitability
    return {
      topic,
      summary: {
        weightedSellingPriceMinor: profitability.weightedSellingPriceMinor,
        weightedVariableCostMinor: profitability.weightedVariableCostMinor,
        weightedContributionMinor: profitability.weightedContributionMinor,
        contributionMarginPercent: profitability.contributionMarginPercent,
        breakEvenEquivalentUnits: profitability.breakEvenEquivalentUnits,
        targetProfitWholeUnits: profitability.targetProfitWholeUnits,
        issueCount: profitability.issues.length,
      },
    }
  }

  if (!summary.readiness) return null
  return {
    topic,
    summary: {
      score: summary.readiness.score,
      components: summary.readiness.components.map(({ id, score, status }) => ({ id, score, status })),
    },
  }
}
