import type { BankAllocation, BankTransaction, CourierSettlementLine, ReconciliationIssue, SharedBusinessData } from '../types/data'

export interface ReconciliationSummary {
  expectedMinor: number
  courierReportedMinor: number
  bankReceivedMinor: number
  unexpectedCourierDeductionMinor: number
  bankOutstandingMinor: number
  totalDifferenceMinor: number
}

export function calculateReconciliationSummary(data: SharedBusinessData): ReconciliationSummary {
  const expectedMinor = data.orders.reduce((sum, order) => sum + order.expectedNetSettlementMinor, 0)
  const courierReportedMinor = data.courierSettlementLines.reduce((sum, line) => sum + line.reportedNetMinor, 0)
  const bankReceivedMinor = data.bankTransactions.filter((transaction) => transaction.direction === 'credit').reduce((sum, transaction) => sum + transaction.amountMinor, 0)
  const unexpectedCourierDeductionMinor = data.reconciliationIssues
    .filter((issue) => issue.type === 'unexpected_courier_deduction')
    .reduce((sum, issue) => sum + issue.amountMinor, 0)
  const bankOutstandingMinor = Math.max(0, courierReportedMinor - allocatedBankMinor(data.bankAllocations, data))
  return {
    expectedMinor,
    courierReportedMinor,
    bankReceivedMinor,
    unexpectedCourierDeductionMinor,
    bankOutstandingMinor,
    totalDifferenceMinor: expectedMinor - bankReceivedMinor,
  }
}

export function allocatedBankMinor(allocations: BankAllocation[], data: SharedBusinessData): number {
  const knownTransactionIds = new Set(data.bankTransactions.map((transaction) => transaction.id))
  return allocations
    .filter((allocation) => knownTransactionIds.has(allocation.bankTransactionId))
    .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0)
}

export function refreshReconciliationIssues(data: SharedBusinessData): ReconciliationIssue[] {
  const issues: ReconciliationIssue[] = []

  for (const line of data.courierSettlementLines) {
    if (line.expectedNetMinor && line.reportedNetMinor < line.expectedNetMinor) {
      const amountMinor = line.expectedNetMinor - line.reportedNetMinor
      issues.push({
        id: `issue-courier-${line.id}`,
        type: 'unexpected_courier_deduction',
        orderId: line.orderId,
        courierSettlementLineId: line.id,
        sourceImportId: line.sourceImportId,
        sourceWorksheet: line.sourceWorksheet,
        sourceRow: line.sourceRow,
        amountMinor,
        currency: 'PKR',
        stage: 'courier_to_order',
        status: 'open',
        explanation: `Courier deducted PKR ${(amountMinor / 100).toFixed(2)}: reported PKR ${(line.reportedNetMinor / 100).toFixed(2)} against an expected PKR ${(line.expectedNetMinor / 100).toFixed(2)}. Review the courier fee or return variance.`,
      })
    }
  }

  const allocatedByCourier = new Map<string, number>()
  for (const allocation of data.bankAllocations) {
    if (allocation.courierSettlementLineId) {
      allocatedByCourier.set(allocation.courierSettlementLineId, (allocatedByCourier.get(allocation.courierSettlementLineId) ?? 0) + allocation.allocatedMinor)
    }
  }
  for (const line of data.courierSettlementLines) {
    const allocatedMinor = allocatedByCourier.get(line.id) ?? 0
    const linkedBankIds = line.settlementReference
      ? data.bankTransactions
        .filter((bank) => bank.direction === 'credit'
          && bank.settlementReference
          && bank.settlementReference === line.settlementReference)
        .map((bank) => bank.id)
      : []
    const linkedBankMinor = linkedBankIds.reduce((sum, bankId) => {
      const bank = data.bankTransactions.find((item) => item.id === bankId)
      return sum + (bank?.amountMinor ?? 0)
    }, 0)
    const coverageMinor = Math.max(allocatedMinor, linkedBankMinor)
    const outstanding = Math.max(0, line.reportedNetMinor - coverageMinor)
    if (outstanding > 0) {
      issues.push({
        id: `issue-bank-${line.id}`,
        type: 'bank_outstanding',
        orderId: line.orderId,
        courierSettlementLineId: line.id,
        sourceImportId: line.sourceImportId,
        sourceWorksheet: line.sourceWorksheet,
        sourceRow: line.sourceRow,
        bankTransactionIds: [
          ...new Set([
            ...data.bankAllocations.filter((allocation) => allocation.courierSettlementLineId === line.id).map((allocation) => allocation.bankTransactionId),
            ...linkedBankIds,
          ]),
        ],
        amountMinor: outstanding,
        currency: 'PKR',
        stage: 'bank_to_courier',
        status: 'open',
        explanation: `Bank is short by PKR ${(outstanding / 100).toFixed(2)}: the courier reported PKR ${(line.reportedNetMinor / 100).toFixed(2)}, but recorded bank allocations cover PKR ${((line.reportedNetMinor - outstanding) / 100).toFixed(2)}. Confirm or add the missing bank credit.`,
      })
    }
  }

  return issues
}

export function getMatchedCourierLines(data: SharedBusinessData): CourierSettlementLine[] {
  return data.courierSettlementLines.filter((line) => line.reportedNetMinor === line.expectedNetMinor)
}

export function getUnmatchedBankTransactions(data: SharedBusinessData): BankTransaction[] {
  const allocated = new Set(data.bankAllocations.map((allocation) => allocation.bankTransactionId))
  return data.bankTransactions.filter((transaction) => !allocated.has(transaction.id))
}
