import { getAllBusinessData, replaceAllBusinessData } from './database'
import type { BankAllocation, ImportBatch, SharedBusinessData } from '../types/data'
import { refreshReconciliationIssues } from '../domain/settlement'

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`

async function mutate(mutator: (data: SharedBusinessData) => void): Promise<SharedBusinessData> {
  const data = await getAllBusinessData()
  mutator(data)
  data.reconciliationIssues = refreshReconciliationIssues(data)
  await replaceAllBusinessData(data)
  return data
}

export interface CourierImportRow {
  orderId: string
  courierName: string
  batchReference?: string
  expectedNetMinor: number
  reportedNetMinor: number
  settlementDate?: string
  sourceImportId: string
  sourceWorksheet: string
  sourceRow: number
}

export interface BankImportRow {
  bankReference: string
  postedDate: string
  amountMinor: number
  currency: 'PKR'
  direction: 'credit' | 'debit'
  sourceImportId: string
  sourceWorksheet: string
  sourceRow: number
}

export async function importCourierRows(rows: CourierImportRow[], batch: ImportBatch): Promise<void> {
  await mutate((data) => {
    for (const row of rows) {
      const duplicate = data.courierSettlementLines.some((line) =>
        line.orderId === row.orderId && line.reportedNetMinor === row.reportedNetMinor && line.sourceImportId === row.sourceImportId)
      if (duplicate) continue

      const id = createId('courier-line')
      data.courierSettlementLines.push({
        id,
        courierName: row.courierName,
        orderId: row.orderId,
        batchId: row.batchReference ? `batch-${row.batchReference}` : undefined,
        expectedNetMinor: row.expectedNetMinor,
        reportedNetMinor: row.reportedNetMinor,
        currency: 'PKR',
        settlementDate: row.settlementDate,
        status: row.reportedNetMinor === row.expectedNetMinor ? 'matched' : 'issue',
        sourceImportId: row.sourceImportId,
        sourceWorksheet: row.sourceWorksheet,
        sourceRow: row.sourceRow,
      })

      if (row.batchReference) {
        const batchId = `batch-${row.batchReference}`
        if (!data.settlementBatches.some((item) => item.id === batchId)) {
          data.settlementBatches.push({
            id: batchId,
            reference: row.batchReference,
            courierName: row.courierName,
            reportedTotalMinor: row.reportedNetMinor,
            settlementDate: row.settlementDate,
            currency: 'PKR',
            provenance: 'imported',
          })
        } else {
          const existing = data.settlementBatches.find((item) => item.id === batchId)
          if (existing) existing.reportedTotalMinor += row.reportedNetMinor
        }
      }
    }
    data.importBatches.push(batch)
  })
}

export async function importBankRows(rows: BankImportRow[], batch: ImportBatch): Promise<void> {
  await mutate((data) => {
    for (const row of rows) {
      const duplicate = data.bankTransactions.some((transaction) =>
        transaction.bankReference === row.bankReference && transaction.amountMinor === row.amountMinor && transaction.postedAt === row.postedDate)
      if (duplicate) continue

      data.bankTransactions.push({
        id: createId('bank'),
        bankReference: row.bankReference,
        postedAt: row.postedDate,
        amountMinor: row.amountMinor,
        currency: 'PKR',
        direction: row.direction,
        provenance: 'imported',
        sourceImportId: row.sourceImportId,
        sourceWorksheet: row.sourceWorksheet,
        sourceRow: row.sourceRow,
      })
    }
    data.importBatches.push(batch)
  })
}

export async function createBankAllocation(bankTransactionId: string, courierSettlementLineId: string, orderId: string | undefined, allocatedMinor: number): Promise<void> {
  await mutate((data) => {
    const bank = data.bankTransactions.find((transaction) => transaction.id === bankTransactionId)
    if (!bank) throw new Error('Bank transaction not found.')
    if (!Number.isInteger(allocatedMinor) || allocatedMinor <= 0) throw new Error('Allocation amount must be a positive PKR minor-unit amount.')

    const alreadyAllocated = data.bankAllocations
      .filter((allocation) => allocation.bankTransactionId === bankTransactionId)
      .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0)
    if (alreadyAllocated + allocatedMinor > bank.amountMinor) throw new Error('Allocation would exceed the bank transaction amount.')

    const line = courierSettlementLineId
      ? data.courierSettlementLines.find((item) => item.id === courierSettlementLineId)
      : undefined
    const lineId = line?.id
    if (courierSettlementLineId && !line) throw new Error('Courier settlement line not found.')

    const allocation: BankAllocation = {
      id: createId('allocation'),
      bankTransactionId,
      courierSettlementLineId: lineId,
      orderId: orderId || line?.orderId,
      allocatedMinor,
      currency: 'PKR',
      allocationType: 'manual',
    }
    data.bankAllocations.push(allocation)
  })
}

export async function removeBankAllocation(allocationId: string): Promise<void> {
  await mutate((data) => {
    data.bankAllocations = data.bankAllocations.filter((allocation) => allocation.id !== allocationId)
  })
}
