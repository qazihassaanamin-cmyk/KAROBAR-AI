import { z } from 'zod'
import type { SharedBusinessData } from '../types/data'

export const BACKUP_FORMAT = 'karobar-iq-backup'
export const BACKUP_VERSION = 2

const recordArray = z.array(z.object({ id: z.string().min(1) }).passthrough())

const currencyRecordArray = z.array(z.object({
  id: z.string().min(1),
  currency: z.enum(['PKR', 'USD', 'EUR', 'GBP', 'AED']).optional(),
}).passthrough())

const pkrRecordArray = z.array(z.object({
  id: z.string().min(1),
  currency: z.literal('PKR').optional(),
}).passthrough())

const fxInvoiceArray = z.array(z.object({
  id: z.string().min(1),
  invoiceCurrency: z.enum(['USD', 'EUR', 'GBP', 'AED']),
  providerFeeCurrency: z.enum(['USD', 'EUR', 'GBP', 'AED']).optional(),
  netPayoutCurrency: z.enum(['USD', 'EUR', 'GBP', 'AED']),
}).passthrough()).superRefine((invoices, context) => {
  invoices.forEach((invoice, index) => {
    if (invoice.providerFeeCurrency && invoice.providerFeeCurrency !== invoice.invoiceCurrency) {
      context.addIssue({ code: 'custom', path: [index, 'providerFeeCurrency'], message: 'Provider fee currency must match invoice currency.' })
    }
    if (invoice.netPayoutCurrency !== invoice.invoiceCurrency) {
      context.addIssue({ code: 'custom', path: [index, 'netPayoutCurrency'], message: 'Net payout currency must match invoice currency.' })
    }
  })
})

const fxPayoutArray = z.array(z.object({
  id: z.string().min(1),
  bankCreditCurrency: z.enum(['PKR']).optional(),
}).passthrough())

export const sharedDataSchema = z.object({
  businessProfiles: z.array(z.object({ id: z.string().min(1), baseCurrency: z.literal('PKR') }).passthrough()),
  customers: recordArray,
  products: pkrRecordArray,
  productCostHistory: pkrRecordArray,
  stockMovements: recordArray,
  orders: pkrRecordArray,
  orderItems: recordArray,
  invoices: pkrRecordArray,
  invoiceLines: recordArray,
  paymentRecords: currencyRecordArray,
  courierSettlementLines: pkrRecordArray,
  settlementBatches: pkrRecordArray,
  bankTransactions: pkrRecordArray,
  bankAllocations: pkrRecordArray,
  expenses: pkrRecordArray,
  financialObligations: pkrRecordArray,
  exportInvoices: fxInvoiceArray,
  fxPayouts: fxPayoutArray,
  importFxPayments: recordArray.optional(),
  fxPayoutAllocations: recordArray.optional(),
  prcRecords: recordArray,
  evidenceDocuments: recordArray,
  importBatches: recordArray,
  reconciliationIssues: pkrRecordArray,
  courierPartners: recordArray.optional(),
  courierRateCards: recordArray.optional(),
  matchAuditLog: recordArray.optional(),
  sourceDocuments: recordArray.optional(),
  documentBlobs: recordArray.optional(),
  suppliers: recordArray.optional(),
  supplierBills: currencyRecordArray.optional(),
  paymentAllocations: currencyRecordArray.optional(),
  ledgerAdjustments: pkrRecordArray.optional(),
  recurringObligations: recordArray.optional(),
  profitabilityPlans: pkrRecordArray,
  cashFlowScenarios: pkrRecordArray,
  locations: recordArray.optional(),
  productVariants: pkrRecordArray.optional(),
  stockBalances: recordArray.optional(),
  purchaseOrders: currencyRecordArray.optional(),
  purchaseOrderLines: recordArray.optional(),
  goodsReceipts: recordArray.optional(),
  goodsReceiptLines: recordArray.optional(),
  landedCostAllocations: recordArray.optional(),
  purchaseReturns: recordArray.optional(),
  orderTenders: recordArray.optional(),
  cashDrawerSessions: recordArray.optional(),
  saleReturns: recordArray.optional(),
  copilotDrafts: recordArray.optional(),
}).strict()

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  createdAt: z.string().datetime(),
  businessName: z.string().min(1),
  data: sharedDataSchema,
})

export type BackupFile = z.infer<typeof backupSchema>

export function createBackupFile(data: SharedBusinessData): BackupFile {
  const business = data.businessProfiles[0]
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    businessName: business?.name ?? 'Unknown Business',
    data: data as unknown as BackupFile['data'],
  }
}

export function parseBackupFile(text: string): SharedBusinessData {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON.')
  }

  const result = backupSchema.safeParse(parsed)
  if (!result.success) {
    throw new Error('This file is not a valid KAROBAR IQ backup. Check the file format and version.')
  }

  const profiles = result.data.data.businessProfiles
  if (profiles.length !== 1) {
    throw new Error('A KAROBAR IQ backup must contain exactly one business profile.')
  }

  return validateSharedBusinessData(result.data.data)
}

export function downloadBackup(data: SharedBusinessData): void {
  const backup = createBackupFile(data)
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const date = new Date().toISOString().slice(0, 10)
  link.href = url
  link.download = `karobar-iq-backup-${date}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function validateSharedBusinessData(data: unknown): SharedBusinessData {
  const result = sharedDataSchema.safeParse(data)
  if (!result.success) {
    const issue = result.error.issues[0]
    const path = issue?.path.length ? ` Problem at ${issue.path.join('.')}: ${issue.message}` : ''
    throw new Error(`Saved KAROBAR IQ data is missing required stores or contains unsupported corrupted records.${path}`)
  }

  const profileCount = result.data.businessProfiles.length
  if (profileCount > 1) {
    throw new Error('Saved KAROBAR IQ data contains more than one business profile.')
  }

  const normalized = result.data as unknown as SharedBusinessData
  return {
    ...normalized,
    courierPartners: normalized.courierPartners ?? [],
    courierRateCards: normalized.courierRateCards ?? [],
    matchAuditLog: normalized.matchAuditLog ?? [],
    sourceDocuments: normalized.sourceDocuments ?? [],
    documentBlobs: normalized.documentBlobs ?? [],
    suppliers: normalized.suppliers ?? [],
    supplierBills: normalized.supplierBills ?? [],
    paymentAllocations: normalized.paymentAllocations ?? [],
    ledgerAdjustments: normalized.ledgerAdjustments ?? [],
    recurringObligations: normalized.recurringObligations ?? [],
    fxPayoutAllocations: normalized.fxPayoutAllocations ?? [],
    importFxPayments: normalized.importFxPayments ?? [],
    locations: normalized.locations ?? [],
    productVariants: normalized.productVariants ?? [],
    stockBalances: normalized.stockBalances ?? [],
    purchaseOrders: normalized.purchaseOrders ?? [],
    purchaseOrderLines: normalized.purchaseOrderLines ?? [],
    goodsReceipts: normalized.goodsReceipts ?? [],
    goodsReceiptLines: normalized.goodsReceiptLines ?? [],
    landedCostAllocations: normalized.landedCostAllocations ?? [],
    purchaseReturns: normalized.purchaseReturns ?? [],
    orderTenders: normalized.orderTenders ?? [],
    cashDrawerSessions: normalized.cashDrawerSessions ?? [],
    saleReturns: normalized.saleReturns ?? [],
    copilotDrafts: normalized.copilotDrafts ?? [],
  }
}
