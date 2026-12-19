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

export interface AskCopilotFact {
  label: string
  value: string
}

export interface AskCopilotSource {
  label: string
  path: string
}

export interface AskCopilotContext {
  mode: 'ask'
  question: string
  topic: string
  facts: AskCopilotFact[]
  sources: AskCopilotSource[]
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
  const dispatchedOrders = data.orders.filter((order) => order.fulfilmentStatus === 'dispatched')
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
    stockWarnings: data.productVariants?.length
      ? data.productVariants
        .filter((variant) => variant.active && variant.physicalStock <= variant.reorderLevel)
        .map((variant) => ({
          id: variant.id,
          name: `${data.products.find((product) => product.id === variant.productId)?.name ?? variant.displayName} (${variant.sku})`,
          physicalStock: variant.physicalStock,
          reorderLevel: variant.reorderLevel,
        }))
      : data.products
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


function formatMinor(minor: number | null | undefined): string {
  if (minor === null || minor === undefined || !Number.isFinite(minor)) return 'unavailable'
  return `PKR ${new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100)}`
}

type CopilotFocusTopic = 'overview' | 'settlement' | 'orders' | 'inventory' | 'cashflow' | 'profitability' | 'readiness' | 'fxtrace'

function detectFocusTopic(question: string): CopilotFocusTopic {
  const q = question.toLowerCase()
  if (/(courier|settlement|bank credit|unpaid settlement|reconcil|discrepan|deduct)/.test(q)) return 'settlement'
  if (/(profit|margin|break-even|break even|contribution|unit econom)/.test(q)) return 'profitability'
  if (/(order|dispatch|invoice|receivab|who owes|customer)/.test(q)) return 'orders'
  if (/(stock|inventory|low stock|reorder|product|sku)/.test(q)) return 'inventory'
  if (/(cash|forecast|runway|obligation|expense|rent|salary|payable|supplier)/.test(q)) return 'cashflow'
  if (/(karobar|readiness|score|health)/.test(q)) return 'readiness'
  if (/(foreign|fx|export|payout|e?prc|usd|eur|gbp|aed|exchange)/.test(q)) return 'fxtrace'
  return 'overview'
}

/**
 * Builds a minimal, privacy-conscious, deterministic business summary for the
 * read-only Business Copilot. It uses only aggregate/derived figures produced by
 * the application's own domain calculations — never customer contact details,
 * addresses, full statements or raw files. The question is answered only from
 * these facts; the AI is not allowed to invent or recalculate money values.
 */
export function buildWorkspaceFacts(data: SharedBusinessData, question: string): AskCopilotContext {
  // Returns an AskCopilotContext accepted by requestCopilotExplanation as a grounded question.
  const summary = calculateCommandCentreSummary(data)
  const topic = detectFocusTopic(question)
  const business = data.businessProfiles[0]
  const facts: AskCopilotFact[] = []
  const sources: AskCopilotSource[] = [{ label: 'Command Centre', path: '/' }]
  const add = (label: string, value: string) => facts.push({ label, value })

  add('Business name', business?.name ?? 'No business profile recorded')

  if (topic === 'overview' || topic === 'settlement') {
    if (summary.settlement) {
      add('Expected courier settlement (all orders)', formatMinor(summary.settlement.expectedMinor))
      add('Courier reported net', formatMinor(summary.settlement.courierReportedMinor))
      add('Bank credits received (PKR)', formatMinor(summary.settlement.bankReceivedMinor))
      add('Unexpected courier deduction', formatMinor(summary.settlement.unexpectedCourierDeductionMinor))
      add('Bank outstanding (reported but not yet credited)', formatMinor(summary.settlement.bankOutstandingMinor))
      add('Total expected-to-bank difference', formatMinor(summary.settlement.totalDifferenceMinor))
      add('Open settlement issues', String(summary.settlement.openIssueCount))
      const lines = data.courierSettlementLines
      const allocatedByLine = new Map<string, number>()
      for (const allocation of data.bankAllocations) {
        if (allocation.courierSettlementLineId) {
          allocatedByLine.set(allocation.courierSettlementLineId, (allocatedByLine.get(allocation.courierSettlementLineId) ?? 0) + allocation.allocatedMinor)
        }
      }
      const unpaidLines = lines.filter((line) => line.reportedNetMinor - (allocatedByLine.get(line.id) ?? 0) > 0)
      add('Courier settlement lines with an unpaid balance', String(unpaidLines.length))
      for (const line of unpaidLines.slice(0, 10)) {
        const outstanding = line.reportedNetMinor - (allocatedByLine.get(line.id) ?? 0)
        add(`Unpaid courier line ${line.orderId ?? line.id}`, `${formatMinor(outstanding)} of ${formatMinor(line.reportedNetMinor)} reported (courier ${line.courierName})`)
      }
      sources.push({ label: 'Settlement Detective', path: '/settlements' })
    } else {
      add('Settlement data', 'No orders, courier reports or bank credits are recorded yet.')
    }
  }

  if (topic === 'overview' || topic === 'orders') {
    add('Dispatched order value', summary.dispatchedSales.orderCount ? formatMinor(summary.dispatchedSales.grossMinor) : 'No dispatched orders')
    add('Dispatched order count', String(summary.dispatchedSales.orderCount))
    const outstandingInvoices = data.invoices
      .filter((invoice) => !['draft', 'cancelled', 'paid'].includes(invoice.status))
      .map((invoice) => ({ invoice, outstanding: Math.max(0, invoice.totalMinor - invoice.paidMinor) }))
      .filter((entry) => entry.outstanding > 0)
    if (data.invoices.length) {
      add('Invoices with an outstanding balance', String(outstandingInvoices.length))
      add('Total invoice receivable outstanding', formatMinor(outstandingInvoices.reduce((sum, entry) => sum + entry.outstanding, 0)))
    }
    if (data.customers.length) add('Customers recorded', String(data.customers.length))
    sources.push({ label: 'Sales & Inventory', path: '/sales-inventory' })
  }

  if (topic === 'overview' || topic === 'inventory') {
    if (data.products.length) {
      add('Products recorded', String(data.products.length))
      add('Low-stock products (at or below reorder level)', String(summary.stockWarnings.length))
      for (const product of summary.stockWarnings.slice(0, 8)) {
        add(`Low stock: ${product.name}`, `${product.physicalStock} in stock, reorder level ${product.reorderLevel}`)
      }
    }
  }

  if (topic === 'profitability' || topic === 'inventory' || topic === 'overview') {
    if (data.products.length) {
      const marginByProduct = data.products
        .filter((product) => product.active && product.sellingPriceMinor > 0)
        .map((product) => {
          const variable = product.purchaseCostMinor + product.packagingCostMinor + product.deliveryCostMinor + product.otherVariableCostMinor
          const contribution = product.sellingPriceMinor - variable
          const marginPercent = (contribution / product.sellingPriceMinor) * 100
          return { name: product.name, sku: product.sku, contribution, marginPercent }
        })
        .sort((left, right) => right.marginPercent - left.marginPercent)
      if (marginByProduct.length) {
        add('Product count with valid margin data', String(marginByProduct.length))
        for (const product of marginByProduct.slice(0, 5)) {
          add(`Highest-margin product: ${product.name} (${product.sku})`, `${product.marginPercent.toFixed(1)}% contribution margin, ${formatMinor(product.contribution)} per unit`)
        }
        const lowest = [...marginByProduct].reverse().slice(0, 5)
        for (const product of lowest) {
          add(`Lowest-margin product: ${product.name} (${product.sku})`, `${product.marginPercent.toFixed(1)}% contribution margin, ${formatMinor(product.contribution)} per unit`)
        }
      }
    }
    // Receipt/document verification is not yet implemented. State this honestly.
    const verifiedDocs = data.sourceDocuments.filter((doc) => doc.status === 'verified').length
    const reviewDocs = data.sourceDocuments.filter((doc) => doc.status === 'needs_review').length
    const flaggedDocs = data.sourceDocuments.filter((doc) => doc.status === 'flagged').length
    add('Receipt verification queue', data.sourceDocuments.length ? `${verifiedDocs} verified, ${reviewDocs} needs review, ${flaggedDocs} flagged` : 'No source documents uploaded yet.')
    if (data.sourceDocuments.length) {
      sources.push({ label: 'Document Verification', path: '/documents' })
    }
  }

  if (topic === 'overview' || topic === 'cashflow') {
    if (summary.cashFlow) {
      add('30-day forecast opening cash', formatMinor(summary.cashFlow.openingMinor))
      add('30-day forecast closing cash', formatMinor(summary.cashFlow.closingMinor))
      add('Forecast expected incoming', formatMinor(summary.cashFlow.incomingMinor))
      add('Forecast planned outgoing', formatMinor(summary.cashFlow.outgoingMinor))
      add('First low-balance date', summary.cashFlow.firstLowBalanceDate ?? 'none within horizon')
      add('First negative-balance date', summary.cashFlow.firstNegativeDate ?? 'none within horizon')
      const upcomingOutgoing = summary.cashFlow.events.filter((event) => event.kind === 'outgoing').slice(0, 8)
      if (upcomingOutgoing.length) {
        add('Upcoming outgoing cash events (next 30 days)', String(summary.cashFlow.events.filter((event) => event.kind === 'outgoing').length))
        for (const event of upcomingOutgoing) {
          add(`Upcoming outgoing: ${event.label}`, `${event.date} · ${formatMinor(event.amountMinor)} (${event.certainty})`)
        }
      } else {
        add('Upcoming outgoing cash events', 'None recorded in the 30-day forecast.')
      }
      sources.push({ label: 'Cash Flow Radar', path: '/cash-flow' })
    } else {
      add('Cash-flow forecast', 'Unavailable until an opening balance or historical payments are recorded.')
    }
  }

  if (topic === 'overview' || topic === 'profitability') {
    if (summary.profitability) {
      add('Weighted contribution per unit', formatMinor(summary.profitability.weightedContributionMinor))
      add('Contribution margin percent', summary.profitability.contributionMarginPercent === null ? 'unavailable' : `${summary.profitability.contributionMarginPercent.toFixed(1)}%`)
      add('Break-even equivalent units', summary.profitability.breakEvenEquivalentUnits === null ? 'unavailable' : summary.profitability.breakEvenEquivalentUnits.toFixed(1))
      sources.push({ label: 'Profitability Lab', path: '/profitability' })
    } else {
      add('Profitability summary', 'Unavailable until a shared profitability plan and product records exist.')
    }
  }

  if (topic === 'overview' || topic === 'readiness') {
    if (summary.readiness) {
      add('Karobar Score (Business Readiness Index)', summary.readiness.score === null ? 'not scored (fewer than three valid categories)' : `${summary.readiness.score} / 100`)
      for (const component of summary.readiness.components) {
        add(`Readiness component: ${component.label}`, component.score === null ? 'unavailable' : `${component.score.toFixed(0)}/100 (${component.status})`)
      }
      sources.push({ label: 'Karobar Score', path: '/karobar-score' })
    }
  }

  if (topic === 'overview' || topic === 'fxtrace') {
    add('FXTRACE tracked invoices', String(summary.fxTrace.invoiceCount))
    add('FXTRACE invoices awaiting a recorded bank credit', String(summary.fxTrace.pendingBankCreditCount))
    const totalForeignFees = data.exportInvoices.reduce((sum, invoice) => sum + invoice.providerFeeMinor, 0)
    const totalBankCredits = data.fxPayouts.reduce((sum, payout) => sum + (typeof payout.bankCreditMinor === 'number' ? payout.bankCreditMinor : 0), 0)
    if (data.exportInvoices.length) {
      add('Total foreign provider fees recorded (foreign currency minor units)', String(totalForeignFees))
      add('Total recorded PKR bank credits from FX payouts', formatMinor(totalBankCredits))
      for (const invoice of data.exportInvoices.slice(0, 8)) {
        const payout = data.fxPayouts.find((entry) => entry.exportInvoiceId === invoice.id)
        const realised = payout?.realizedRateMinorPerUnit !== undefined ? `PKR ${(payout.realizedRateMinorPerUnit / 100).toFixed(2)}/${invoice.invoiceCurrency}` : 'unavailable'
        const benchmarkDiff = payout?.differenceAgainstBenchmarkMinor !== undefined ? formatMinor(payout.differenceAgainstBenchmarkMinor) : 'unavailable'
        add(`FX invoice ${invoice.reference}`, `${(invoice.invoiceAmountMinor / 100).toFixed(2)} ${invoice.invoiceCurrency} gross, fee ${(invoice.providerFeeMinor / 100).toFixed(2)} ${invoice.invoiceCurrency}, net ${(invoice.netPayoutMinor / 100).toFixed(2)} ${invoice.invoiceCurrency}; realised rate ${realised}; benchmark difference ${benchmarkDiff}`)
      }
    }
    sources.push({ label: 'FXTRACE', path: '/fxtrace' })
  }

  return { mode: 'ask', question, topic, facts, sources }
}
