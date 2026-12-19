import type { ImportFxPayment, SharedBusinessData } from '../types/data'
import { mutateBusinessDataAtomically } from './database'

export type ImportFxPaymentDraft = Omit<ImportFxPayment, 'id' | 'createdAt' | 'updatedAt' | 'provenance'> & { id?: string }
const createId = () => `import-fx-${crypto.randomUUID()}`
const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(`${date}T00:00:00Z`))

export async function saveImportFxPayment(draft: ImportFxPaymentDraft): Promise<SharedBusinessData> {
  return mutateBusinessDataAtomically(data => {
    if (!data.businessProfiles.length) throw new Error('Create a business workspace before recording an import payment.')
    if (!draft.reference.trim()) throw new Error('Enter the supplier invoice or remittance reference.')
    if (!['USD', 'EUR', 'GBP', 'AED'].includes(draft.currency)) throw new Error('Choose a supported foreign currency.')
    if (!Number.isSafeInteger(draft.principalMinor) || draft.principalMinor <= 0 || !Number.isSafeInteger(draft.foreignFeesMinor) || draft.foreignFeesMinor < 0) throw new Error('Enter valid foreign-currency principal and fee amounts.')
    if ((draft.principalRateMinorPerUnit !== undefined && (!Number.isSafeInteger(draft.principalRateMinorPerUnit) || draft.principalRateMinorPerUnit <= 0)) || (draft.feeRateMinorPerUnit !== undefined && (!Number.isSafeInteger(draft.feeRateMinorPerUnit) || draft.feeRateMinorPerUnit <= 0))) throw new Error('Recorded conversion rates must be positive integer minor-unit rates.')
    if (!Number.isSafeInteger(draft.customsFreightMinor) || draft.customsFreightMinor < 0 || (draft.bankDebitMinor !== undefined && (!Number.isSafeInteger(draft.bankDebitMinor) || draft.bankDebitMinor <= 0))) throw new Error('PKR bank debit must be positive and customs/freight must be non-negative minor-unit amounts.')
    if (!validDate(draft.transferDate) || (draft.expectedDate && !validDate(draft.expectedDate)) || (draft.customsFreightDate && !validDate(draft.customsFreightDate)) || (draft.paidAt && !validDate(draft.paidAt))) throw new Error('Enter valid calendar dates.')
    if (draft.supplierBillId && !data.supplierBills.some((bill) => bill.id === draft.supplierBillId && bill.currency === draft.currency)) throw new Error('The linked supplier bill is missing or uses another currency.')
    if (draft.purchaseOrderId && !data.purchaseOrders?.some((po) => po.id === draft.purchaseOrderId && po.currency === draft.currency)) throw new Error('The linked purchase order is missing or uses another currency.')
    if (draft.goodsReceiptId && !data.goodsReceipts?.some((receipt) => receipt.id === draft.goodsReceiptId)) throw new Error('The linked goods receipt could not be found.')
    for (const allocation of draft.skuAllocations) {
      if (!data.productVariants?.some((variant) => variant.id === allocation.variantId)) throw new Error('An allocated SKU could not be found.')
      if (!Number.isSafeInteger(allocation.quantity) || allocation.quantity <= 0 || !Number.isSafeInteger(allocation.landedCostMinor) || allocation.landedCostMinor < 0) throw new Error('SKU allocations require positive quantities and non-negative PKR landed costs.')
    }
    const convertedPrincipal = draft.principalRateMinorPerUnit ? Math.round(draft.principalMinor * draft.principalRateMinorPerUnit / 100) : undefined
    const convertedFee = draft.feeRateMinorPerUnit ? Math.round(draft.foreignFeesMinor * draft.feeRateMinorPerUnit / 100) : undefined
    const bankDebitMinor = draft.bankDebitMinor ?? (convertedPrincipal !== undefined && convertedFee !== undefined ? convertedPrincipal + convertedFee : undefined)
    if (draft.status === 'planned' && (typeof bankDebitMinor !== 'number' || !draft.expectedDate)) throw new Error('Planned remittances need a calculated or entered PKR debit and expected date.')
    if (draft.status === 'paid' && (!draft.paidAt || typeof bankDebitMinor !== 'number')) throw new Error('Paid remittances need a bank debit amount and debit date.')
    const allocationTotal = draft.skuAllocations.reduce((sum, item) => sum + item.landedCostMinor, 0)
    const landedBatchTotal = (bankDebitMinor ?? 0) + draft.customsFreightMinor
    if (draft.skuAllocations.length && allocationTotal !== landedBatchTotal) throw new Error('SKU landed-cost allocations must equal the PKR bank debit plus customs/freight.')

    const id = draft.id ?? createId()
    const existing = (data.importFxPayments ?? []).find((item) => item.id === id)
    if (draft.id && !existing) throw new Error('The outgoing FX record could not be found.')
    const record: ImportFxPayment = { ...draft, id, reference: draft.reference.trim(), bankDebitMinor, createdAt: existing?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString(), provenance: 'manual' }
    data.importFxPayments = [...(data.importFxPayments ?? []).filter((item) => item.id !== id), record]
    const oldHistoryIds = new Set(data.productCostHistory.filter((item) => item.id.startsWith(`import-fx-cost:${id}:`)).map((item) => item.id))
    data.productCostHistory = data.productCostHistory.filter((item) => !oldHistoryIds.has(item.id))
    for (const allocation of record.skuAllocations) {
      const variant = data.productVariants?.find((item) => item.id === allocation.variantId)
      if (!variant) continue
      const costPerUnit = Math.round(allocation.landedCostMinor / allocation.quantity)
      data.productCostHistory.push({ id: `import-fx-cost:${id}:${variant.id}`, productId: variant.productId, variantId: variant.id, goodsReceiptId: record.goodsReceiptId, effectiveDate: record.transferDate, purchaseCostMinor: costPerUnit, packagingCostMinor: variant.packagingCostMinor, deliveryCostMinor: variant.deliveryCostMinor, otherVariableCostMinor: variant.otherVariableCostMinor, landedUnitCostMinor: costPerUnit, landedCost: { importCostMinor: costPerUnit }, currency: 'PKR', source: 'manual', note: `Linked import FX payment ${record.reference}; total allocated PKR ${allocation.landedCostMinor}.` })
    }
    return data
  })
}

export async function deleteImportFxPayment(id: string): Promise<SharedBusinessData> {
  return mutateBusinessDataAtomically(data => {
    data.importFxPayments = (data.importFxPayments ?? []).filter((record) => record.id !== id)
    data.productCostHistory = data.productCostHistory.filter((record) => !record.id.startsWith(`import-fx-cost:${id}:`))
    return data
  })
}

