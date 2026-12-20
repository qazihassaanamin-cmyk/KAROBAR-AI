import { z } from 'zod'
import { checkJournal } from '../domain/accounting'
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
  accountingEntries: z.array(z.object({
    id: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), description: z.string().trim().min(1),
    lines: z.array(z.object({ account: z.string().min(1), debitMinor: z.number().int().nonnegative(), creditMinor: z.number().int().nonnegative() })).min(2),
    sourceKey: z.string().optional(), sourceFingerprint: z.string().optional(), reversalOf: z.string().optional(), createdAt: z.string(),
  }).superRefine((entry, context) => {
    const debit = entry.lines.reduce((sum, line) => sum + line.debitMinor, 0)
    const credit = entry.lines.reduce((sum, line) => sum + line.creditMinor, 0)
    if (!Number.isSafeInteger(debit) || debit <= 0 || debit !== credit || entry.lines.some(line => (line.debitMinor > 0) === (line.creditMinor > 0))) context.addIssue({code: 'custom', message: 'Journal entry must balance and each line must have one positive amount.'})
  })).optional(),
}).strict()

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  createdAt: z.string().datetime(),
  businessName: z.string().min(1),
  data: sharedDataSchema,
})

export type BackupFile = z.infer<typeof backupSchema>

function encodeBlob(buffer: ArrayBuffer): string {
  const bytes=new Uint8Array(buffer)
  let raw=''
  for(let offset=0;offset<bytes.length;offset+=8192) raw+=String.fromCharCode(...bytes.subarray(offset,offset+8192))
  return btoa(raw)
}
export function createBackupFile(data: SharedBusinessData): BackupFile {
  const business = data.businessProfiles[0]
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    businessName: business?.name ?? 'Unknown Business',
    data: { ...data, documentBlobs: data.documentBlobs.map(blob=>{
      if(!(blob.data instanceof ArrayBuffer)) throw Error('A saved attachment is missing its original bytes. Reattach it before exporting.')
      return {...blob,data:{encoding:'base64',bytes:encodeBlob(blob.data)}}
    }) } as unknown as BackupFile['data'],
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

  const restored={...result.data.data}
  const missing=new Set<string>()
  restored.documentBlobs=(restored.documentBlobs??[]).flatMap(blob=>{
    const encoded=blob.data as {encoding?:string;bytes?:string}|undefined
    if(encoded?.encoding!=='base64'||typeof encoded.bytes!=='string') { missing.add(String(blob.documentId)); return [] }
    if(encoded.bytes.length>14*1024*1024) throw Error('Attachment exceeds the backup file limit.')
    try{
      const raw=atob(encoded.bytes)
      const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0))
      return [{...blob,data:bytes.buffer}]
    }catch{throw Error('A backup attachment is damaged. Choose an intact backup.')}
  })
  restored.sourceDocuments=(restored.sourceDocuments??[]).map(doc=>{
    if(!missing.has(doc.id)) return doc
    return {...doc,status:'flagged',confirmedByUser:false,validationIssues:[{code:'missing_backup_file',severity:'error',message:'The original attachment was not included in this older backup. Upload it again.'}]}
  })
  return validateSharedBusinessData(restored)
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
  // Only replace old built-in demo labels; never rename a real business or its records.
  const legacy = normalized.businessProfiles[0]
  if (legacy?.id === 'business-j-reference' && legacy.provenance === 'demo') {
    if (legacy.name === 'J. (reference workspace)') legacy.name = 'Demo clothing shop'
    for (const customer of normalized.customers) if (customer.displayName === 'Synthetic customer') customer.displayName = 'Ahsan Clothing Store'
    for (const plan of normalized.profitabilityPlans) if (plan.name === 'Synthetic reference assortment mix') plan.name = 'Clothing sales plan'
  }
  const journals = normalized.accountingEntries ?? []
  const ids = new Set(journals.map(e=>e.id))
  if(ids.size!==journals.length) throw Error('Duplicate accounting journal ID.')
  const reversals=new Set<string>()
  for(const entry of journals) {
    checkJournal(entry)
    if(entry.reversalOf){
      const original=journals.find(e=>e.id===entry.reversalOf)
      if(!original || original.reversalOf || reversals.has(original.id) || entry.date<original.date || JSON.stringify(entry.lines)!==JSON.stringify(original.lines.map(l=>({account:l.account,debitMinor:l.creditMinor,creditMinor:l.debitMinor})))) throw Error('Invalid accounting reversal.')
      reversals.add(original.id)
    }
  }
  const activeKeys=new Set<string>()
  for(const entry of journals) if(entry.sourceKey&&!entry.reversalOf&&!reversals.has(entry.id)){
    if(activeKeys.has(entry.sourceKey)) throw Error('Duplicate active accounting source.')
    activeKeys.add(entry.sourceKey)
  }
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
    accountingEntries: normalized.accountingEntries ?? [],
  }
}

