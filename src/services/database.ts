import { openDB } from 'idb'
import type { DBSchema, IDBPDatabase } from 'idb'
import { migrateSharedBusinessData } from '../domain/catalogueMigration'
import type { SharedBusinessData } from '../types/data'
import { validateSharedBusinessData } from './backup'

export const DATABASE_NAME = 'karobar-iq'
export const DATABASE_VERSION = 12
export const BUSINESS_DATA_UPDATED_EVENT = 'karobar-business-data-updated'

export const STORE_NAMES = [
  'businessProfiles', 'customers', 'products', 'productCostHistory', 'stockMovements',
  'orders', 'orderItems', 'invoices', 'invoiceLines', 'paymentRecords',
  'courierSettlementLines', 'settlementBatches', 'bankTransactions', 'bankAllocations',
  'expenses', 'financialObligations', 'exportInvoices', 'fxPayouts', 'importFxPayments', 'fxPayoutAllocations', 'prcRecords',
  'evidenceDocuments', 'importBatches', 'reconciliationIssues', 'profitabilityPlans', 'cashFlowScenarios',
  'courierPartners', 'courierRateCards', 'matchAuditLog',
  'sourceDocuments', 'documentBlobs',
  'suppliers', 'supplierBills', 'paymentAllocations', 'ledgerAdjustments', 'recurringObligations',
  'locations', 'productVariants', 'stockBalances',
  'purchaseOrders', 'purchaseOrderLines', 'goodsReceipts', 'goodsReceiptLines', 'landedCostAllocations', 'purchaseReturns',
  'orderTenders', 'cashDrawerSessions', 'saleReturns', 'copilotDrafts', 'accountingEntries',
] as const

export type StoreName = (typeof STORE_NAMES)[number]

interface KarobarDB extends DBSchema {
  migrationBackups: {
    key: string
    value: {
      id: string
      fromVersion: number
      toVersion: number
      createdAt: string
      stores: Record<string, unknown[]>
    }
  }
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
  importFxPayments: { key: string; value: unknown }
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
  locations: { key: string; value: unknown }
  productVariants: { key: string; value: unknown }
  stockBalances: { key: string; value: unknown }
  purchaseOrders: { key: string; value: unknown }
  purchaseOrderLines: { key: string; value: unknown }
  goodsReceipts: { key: string; value: unknown }
  goodsReceiptLines: { key: string; value: unknown }
  landedCostAllocations: { key: string; value: unknown }
  purchaseReturns: { key: string; value: unknown }
  orderTenders: { key: string; value: unknown }
  cashDrawerSessions: { key: string; value: unknown }
  saleReturns: { key: string; value: unknown }
  copilotDrafts: { key: string; value: unknown }
  accountingEntries: { key: string; value: unknown }
}

export async function openKarobarDatabase(): Promise<IDBPDatabase<KarobarDB>> {
  let migrationError: unknown
  try {
    return await openDB<KarobarDB>(DATABASE_NAME, DATABASE_VERSION, {
      async upgrade(database, oldVersion, _newVersion, transaction) {
        try {
          if (oldVersion > 0 && !database.objectStoreNames.contains('migrationBackups')) {
            database.createObjectStore('migrationBackups', { keyPath: 'id' })
          }

          if (oldVersion > 0) {
            const stores: Record<string, unknown[]> = {}
            for (const storeName of STORE_NAMES) {
              if (!database.objectStoreNames.contains(storeName)) continue
              stores[storeName] = await transaction.objectStore(storeName).getAll()
            }
            await transaction.objectStore('migrationBackups').put({
              id: `schema-v${oldVersion}-to-v${DATABASE_VERSION}`,
              fromVersion: oldVersion,
              toVersion: DATABASE_VERSION,
              createdAt: new Date().toISOString(),
              stores,
            })
          }

          for (const storeName of STORE_NAMES) {
            if (!database.objectStoreNames.contains(storeName)) {
              database.createObjectStore(storeName, { keyPath: 'id' })
            }
          }

          if (oldVersion > 0 && oldVersion < DATABASE_VERSION) {
            const snapshot: Record<string, unknown[]> = {}
            for (const storeName of STORE_NAMES) {
              snapshot[storeName] = await transaction.objectStore(storeName).getAll()
            }
            const validated = validateSharedBusinessData(snapshot)
            const { data: migrated } = migrateSharedBusinessData(validated)
            const migratedValidated = validateSharedBusinessData(migrated)

            const storesToSync: StoreName[] = [
              'locations',
              'productVariants',
              'stockBalances',
              'stockMovements',
              'orderItems',
              'invoiceLines',
              'productCostHistory',
              'orderTenders',
              'cashDrawerSessions',
              'saleReturns',
            ]
            for (const storeName of storesToSync) {
              const store = transaction.objectStore(storeName)
              const records = (migratedValidated[storeName] ?? []) as Array<{ id: string }>
              for (const record of records) {
                await store.put(record)
              }
            }
          }
        } catch (error) {
          migrationError = error
          transaction.abort()
          await transaction.done.catch(() => undefined)
        }
      },
    })
  } catch (error) {
    if (migrationError instanceof Error) throw migrationError
    throw error
  }
}

export async function replaceAllBusinessData(data: SharedBusinessData): Promise<void> {
  const validated = validateSharedBusinessData(data)
  const migrated = migrateSharedBusinessData(validated).data
  const database = await openKarobarDatabase()
  const transaction = database.transaction(STORE_NAMES as unknown as StoreName[], 'readwrite')
  try {
    for (const storeName of STORE_NAMES) await transaction.objectStore(storeName).clear()
    for (const storeName of STORE_NAMES) {
      const store = transaction.objectStore(storeName)
      for (const record of (migrated[storeName] ?? []) as Array<{ id: string }>) await store.put(record)
    }
    await transaction.done
  } catch (error) {
    transaction.abort()
    await transaction.done.catch(() => undefined)
    database.close()
    throw error
  }
  database.close()
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(BUSINESS_DATA_UPDATED_EVENT))
}

/** Remove this device's business only after the UI confirms and exports a backup. */
export async function clearLocalBusinessData(expectedBusinessId: string): Promise<void> {
  const database = await openKarobarDatabase()
  const hasMigrationBackups = database.objectStoreNames.contains('migrationBackups')
  const transaction = database.transaction(hasMigrationBackups ? [...STORE_NAMES, 'migrationBackups'] : [...STORE_NAMES], 'readwrite')
  try {
    const profiles = await transaction.objectStore('businessProfiles').getAll() as Array<{id?: string}>
    if (profiles.length !== 1 || profiles[0].id !== expectedBusinessId) throw Error('The active shop changed. Try again.')
    for (const storeName of STORE_NAMES) await transaction.objectStore(storeName).clear()
    if (hasMigrationBackups) await transaction.objectStore('migrationBackups').clear()
    await transaction.done
  } catch (error) {
    transaction.abort()
    await transaction.done.catch(() => undefined)
    throw error
  } finally {
    database.close()
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(BUSINESS_DATA_UPDATED_EVENT))
}

export async function mutateBusinessDataAtomically<T>(mutator: (data: SharedBusinessData) => T): Promise<T> {
  const database = await openKarobarDatabase()
  const transaction = database.transaction(STORE_NAMES as unknown as StoreName[], 'readwrite')
  try {
    const snapshot: Record<string, unknown[]> = {}
    for (const storeName of STORE_NAMES) snapshot[storeName] = await transaction.objectStore(storeName).getAll()
    const data = migrateSharedBusinessData(validateSharedBusinessData(snapshot)).data
    const result = mutator(data)
    const migrated = migrateSharedBusinessData(validateSharedBusinessData(data)).data
    const validated = validateSharedBusinessData(migrated)
    for (const storeName of STORE_NAMES) {
      const store = transaction.objectStore(storeName)
      await store.clear()
      for (const record of (validated[storeName] ?? []) as Array<{ id: string }>) await store.put(record)
    }
    await transaction.done
    database.close()
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(BUSINESS_DATA_UPDATED_EVENT))
    return result
  } catch (error) {
    transaction.abort()
    await transaction.done.catch(() => undefined)
    database.close()
    throw error
  }
}

export async function getAllBusinessData(): Promise<SharedBusinessData> {
  const database = await openKarobarDatabase()
  const result: Record<string, unknown[]> = {}

  try {
    const transaction = database.transaction(STORE_NAMES as unknown as StoreName[], 'readonly')
    await Promise.all(STORE_NAMES.map(async (storeName) => {
      result[storeName] = await transaction.objectStore(storeName).getAll()
    }))
    await transaction.done
  } finally {
    database.close()
  }
  const validated = validateSharedBusinessData(result)
  const variants = validated.productVariants ?? []
  const balances = validated.stockBalances ?? []
  const hasUnmigratedCatalogue =
    validated.products.some((product) => !variants.some((variant) => variant.productId === product.id)) ||
    variants.some((variant) => !balances.some((balance) => balance.variantId === variant.id)) ||
    (validated.products.length > 0 && !(validated.locations ?? []).some((location) => location.isDefault))
  if (hasUnmigratedCatalogue) {
    return migrateSharedBusinessData(validated).data
  }
  return validated
}

export async function isBusinessDataEmpty(): Promise<boolean> {
  const data = await getAllBusinessData()
  return data.businessProfiles.length === 0
}

