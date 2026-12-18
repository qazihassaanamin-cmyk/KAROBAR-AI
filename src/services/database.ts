import { openDB } from 'idb'
import type { DBSchema, IDBPDatabase } from 'idb'
import type { SharedBusinessData } from '../types/data'
import { validateSharedBusinessData } from './backup'

export const DATABASE_NAME = 'karobar-iq'
export const DATABASE_VERSION = 6
export const BUSINESS_DATA_UPDATED_EVENT = 'karobar-business-data-updated'

export const STORE_NAMES = [
  'businessProfiles', 'customers', 'products', 'productCostHistory', 'stockMovements',
  'orders', 'orderItems', 'invoices', 'invoiceLines', 'paymentRecords',
  'courierSettlementLines', 'settlementBatches', 'bankTransactions', 'bankAllocations',
  'expenses', 'financialObligations', 'exportInvoices', 'fxPayouts', 'fxPayoutAllocations', 'prcRecords',
  'evidenceDocuments', 'importBatches', 'reconciliationIssues', 'profitabilityPlans', 'cashFlowScenarios',
  'courierPartners', 'courierRateCards', 'matchAuditLog',
  'sourceDocuments', 'documentBlobs',
  'suppliers', 'supplierBills', 'paymentAllocations', 'ledgerAdjustments', 'recurringObligations',
] as const

export type StoreName = (typeof STORE_NAMES)[number]

interface KarobarDB extends DBSchema {
  businessProfiles: { key: string; value: unknown }
  customers: { key: string; value: unknown }
  products: { key: string; value: unknown }
  productCostHistory: { key: string; value: unknown }
  stockMovements: { key: string; value: unknown }
  orders: { key: string; value: unknown }
  orderItems: { key: string; value: unknown }
  invoices: { key: string; value: unknown }
  invoiceLines: { key: string; value: unknown }
  paymentRecords: { key: string; value: unknown }
  courierSettlementLines: { key: string; value: unknown }
  settlementBatches: { key: string; value: unknown }
  bankTransactions: { key: string; value: unknown }
  bankAllocations: { key: string; value: unknown }
  expenses: { key: string; value: unknown }
  financialObligations: { key: string; value: unknown }
  exportInvoices: { key: string; value: unknown }
  fxPayouts: { key: string; value: unknown }
  fxPayoutAllocations: { key: string; value: unknown }
  prcRecords: { key: string; value: unknown }
  evidenceDocuments: { key: string; value: unknown }
  importBatches: { key: string; value: unknown }
  reconciliationIssues: { key: string; value: unknown }
  profitabilityPlans: { key: string; value: unknown }
  cashFlowScenarios: { key: string; value: unknown }
  courierPartners: { key: string; value: unknown }
  courierRateCards: { key: string; value: unknown }
  matchAuditLog: { key: string; value: unknown }
  sourceDocuments: { key: string; value: unknown }
  documentBlobs: { key: string; value: unknown }
  suppliers: { key: string; value: unknown }
  supplierBills: { key: string; value: unknown }
  paymentAllocations: { key: string; value: unknown }
  ledgerAdjustments: { key: string; value: unknown }
  recurringObligations: { key: string; value: unknown }
}

export async function openKarobarDatabase(): Promise<IDBPDatabase<KarobarDB>> {
  return openDB<KarobarDB>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade(database) {
      for (const storeName of STORE_NAMES) {
        if (!database.objectStoreNames.contains(storeName)) {
          database.createObjectStore(storeName, { keyPath: 'id' })
        }
      }
    },
  })
}

export async function replaceAllBusinessData(data: SharedBusinessData): Promise<void> {
  const validated = validateSharedBusinessData(data)
  const database = await openKarobarDatabase()
  const transaction = database.transaction(STORE_NAMES as unknown as StoreName[], 'readwrite')

  for (const storeName of STORE_NAMES) {
    await transaction.objectStore(storeName).clear()
  }

  for (const storeName of STORE_NAMES) {
    const records = validated[storeName] as Array<{ id: string }>
    for (const record of records) {
      await transaction.objectStore(storeName).put(record)
    }
  }

  await transaction.done
  database.close()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(BUSINESS_DATA_UPDATED_EVENT))
  }
}

export async function getAllBusinessData(): Promise<SharedBusinessData> {
  const database = await openKarobarDatabase()
  const result: Record<string, unknown[]> = {}

  for (const storeName of STORE_NAMES) {
    result[storeName] = await database.getAll(storeName)
  }

  database.close()
  return validateSharedBusinessData(result)
}

export async function isBusinessDataEmpty(): Promise<boolean> {
  const database = await openKarobarDatabase()
  const count = await database.count('businessProfiles')
  database.close()
  return count === 0
}
