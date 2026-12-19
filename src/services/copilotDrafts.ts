import { mutateBusinessDataAtomically } from './database'
import type { CopilotDraftType, CopilotSavedDraft, SharedBusinessData } from '../types/data'

export interface ValidatedCopilotDraft {
  kind: CopilotDraftType
  title: string
  payload: Record<string, unknown>
}

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const text = (value: unknown, field: string, max = 180) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${field} must be a non-empty text value (maximum ${max} characters).`)
  return value.trim()
}
const integer = (value: unknown, field: string, min = 0, max = 1_000_000_000) => {
  if (!Number.isSafeInteger(value) || Number(value) < min || Number(value) > max) throw new Error(`${field} must be a whole number between ${min} and ${max}.`)
  return Number(value)
}
const date = (value: unknown, field: string) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) throw new Error(`${field} must be a valid YYYY-MM-DD date.`)
  return value
}

function assertKnownLines(data: SharedBusinessData, value: unknown, required = true) {
  if (!Array.isArray(value) || (required && !value.length) || value.length > 100) throw new Error('Draft lines must be a list of 1–100 valid items.')
  return value.map((raw, index) => {
    if (!isRecord(raw)) throw new Error(`Draft line ${index + 1} is invalid.`)
    const variantId = text(raw.variantId, `Line ${index + 1} variant ID`, 120)
    if (!(data.productVariants ?? []).some((variant) => variant.id === variantId)) throw new Error(`Draft line ${index + 1} refers to an unknown variant.`)
    return { variantId, orderedQty: integer(raw.orderedQty, `Line ${index + 1} quantity`, 1, 1_000_000), unitCostMinor: integer(raw.unitCostMinor, `Line ${index + 1} unit cost`), discountMinor: integer(raw.discountMinor ?? 0, `Line ${index + 1} discount`) }
  })
}

export function validateCopilotDraft(data: SharedBusinessData, kind: CopilotDraftType, raw: unknown): ValidatedCopilotDraft {
  if (!isRecord(raw)) throw new Error('The assistant did not return a valid draft object.')
  const title = text(raw.title, 'Draft title')
  let payload: Record<string, unknown>
  if (kind === 'product_setup') {
    const sku = text(raw.sku, 'SKU', 64)
    if (data.products.some((product) => product.sku.toLowerCase() === sku.toLowerCase())) throw new Error('That SKU already exists in this workspace.')
    payload = {
      sku, name: text(raw.name, 'Product name'),
      sellingPriceMinor: integer(raw.sellingPriceMinor, 'Selling price', 1), purchaseCostMinor: integer(raw.purchaseCostMinor, 'Purchase cost'),
      packagingCostMinor: integer(raw.packagingCostMinor ?? 0, 'Packaging cost'), deliveryCostMinor: integer(raw.deliveryCostMinor ?? 0, 'Delivery cost'),
      otherVariableCostMinor: integer(raw.otherVariableCostMinor ?? 0, 'Other variable cost'), reorderLevel: integer(raw.reorderLevel ?? 0, 'Reorder level', 0, 1_000_000),
    }
  } else if (kind === 'customer_setup') {
    payload = { displayName: text(raw.displayName, 'Customer name') }
  } else if (kind === 'purchase_order' || kind === 'reorder_list') {
    const supplierId = text(raw.supplierId, 'Supplier ID', 120)
    const locationId = text(raw.locationId, 'Location ID', 120)
    if (!data.suppliers.some((supplier) => supplier.id === supplierId)) throw new Error('Draft supplier is not in this workspace.')
    if (!(data.locations ?? []).some((location) => location.id === locationId && location.active)) throw new Error('Draft location is not an active workspace location.')
    payload = { supplierId, locationId, orderDate: date(raw.orderDate ?? data.businessProfiles[0]?.snapshotDate, 'Order date'), lines: assertKnownLines(data, raw.lines) }
  } else if (kind === 'supplier_bill') {
    const supplierId = text(raw.supplierId, 'Supplier ID', 120)
    const billNumber = text(raw.billNumber, 'Bill number', 100)
    if (!data.suppliers.some((supplier) => supplier.id === supplierId)) throw new Error('Draft supplier is not in this workspace.')
    if (data.supplierBills.some((bill) => bill.supplierId === supplierId && bill.billNumber.toLowerCase() === billNumber.toLowerCase())) throw new Error('That bill number is already recorded for this supplier.')
    const currency = raw.currency
    if (!['PKR', 'USD', 'EUR', 'GBP', 'AED'].includes(String(currency))) throw new Error('Bill currency must be PKR, USD, EUR, GBP, or AED.')
    payload = { supplierId, billNumber, issueDate: date(raw.issueDate, 'Issue date'), dueDate: raw.dueDate ? date(raw.dueDate, 'Due date') : null, amountMinor: integer(raw.amountMinor, 'Bill amount', 1), currency, note: raw.note === undefined || raw.note === '' ? '' : text(raw.note, 'Bill note', 500) }
  } else if (kind === 'customer_reminder') {
    const customerId = text(raw.customerId, 'Customer ID', 120)
    if (!data.customers.some((customer) => customer.id === customerId)) throw new Error('Draft customer is not in this workspace.')
    const invoiceIds = Array.isArray(raw.invoiceIds) ? raw.invoiceIds : []
    if (invoiceIds.length > 20 || invoiceIds.some((id) => typeof id !== 'string' || !data.invoices.some((invoice) => invoice.id === id && invoice.customerId === customerId))) throw new Error('Reminder invoice IDs must belong to the selected customer.')
    payload = { customerId, message: text(raw.message, 'Reminder message', 600), dueDate: raw.dueDate ? date(raw.dueDate, 'Due date') : null, invoiceIds }
  } else if (kind === 'cash_flow_scenario') {
    const changes = raw.changes
    if (!Array.isArray(changes) || changes.length > 50) throw new Error('Scenario changes must be a list of at most 50 items.')
    if (raw.kind !== 'base' && raw.kind !== 'stress') throw new Error('Scenario kind must be base or stress.')
    payload = {
      snapshotDate: date(raw.snapshotDate ?? data.businessProfiles[0]?.snapshotDate, 'Snapshot date'),
      openingCashMinor: integer(raw.openingCashMinor, 'Opening cash'), horizonDays: integer(raw.horizonDays, 'Horizon days', 1, 365),
      kind: raw.kind,
      changes: changes.map((item, index) => {
        if (!isRecord(item) || !['delay_inflow', 'add_expense'].includes(String(item.kind))) throw new Error(`Scenario change ${index + 1} is invalid.`)
        return { kind: item.kind, obligationId: typeof item.obligationId === 'string' && data.financialObligations.some((obligation) => obligation.id === item.obligationId) ? item.obligationId : undefined, date: date(item.date, `Scenario change ${index + 1} date`), amountMinor: integer(item.amountMinor, `Scenario change ${index + 1} amount`) }
      }),
    }
  } else {
    const reportId = text(raw.reportId, 'Report ID', 80)
    const allowed = new Set(['orders', 'sales_by_channel', 'pos_shifts', 'customer_segments', 'cashflow', 'profitability', 'invoices', 'customers', 'suppliers', 'receivables_aging', 'payables_aging', 'settlement_discrepancies', 'courier_fee_variance', 'expenses', 'product_profitability', 'inventory', 'stock_movements', 'purchase_orders', 'goods_receipts', 'source_documents', 'landed_costs', 'purchase_returns', 'fx', 'audit_history'])
    if (!allowed.has(reportId)) throw new Error('Draft report type is not supported.')
    const filters = isRecord(raw.filters) ? raw.filters : {}
    payload = { reportId, filters: { fromDate: filters.fromDate ? date(filters.fromDate, 'Start date') : null, toDate: filters.toDate ? date(filters.toDate, 'End date') : null, channel: typeof filters.channel === 'string' ? filters.channel.slice(0, 40) : null, locationId: typeof filters.locationId === 'string' && data.locations?.some((location) => location.id === filters.locationId) ? filters.locationId : null, customerId: typeof filters.customerId === 'string' && data.customers.some((customer) => customer.id === filters.customerId) ? filters.customerId : null, supplierId: typeof filters.supplierId === 'string' && data.suppliers.some((supplier) => supplier.id === filters.supplierId) ? filters.supplierId : null, productId: typeof filters.productId === 'string' && data.products.some((product) => product.id === filters.productId) ? filters.productId : null } }
  }
  return { kind, title, payload }
}

export async function approveCopilotDraft(draft: ValidatedCopilotDraft, confirmed: boolean): Promise<CopilotSavedDraft> {
  if (confirmed !== true) throw new Error('Explicit user approval is required to save this draft.')
  return mutateBusinessDataAtomically((data) => {
    data.copilotDrafts ??= []
    const at = new Date().toISOString()
    const saved: CopilotSavedDraft = { id: `copilot-draft-${crypto.randomUUID()}`, kind: draft.kind, title: draft.title, payload: draft.payload, status: 'approved_draft', createdAt: at, approvedAt: at, approvalAudit: { actor: 'user', action: 'approved_draft', at, note: 'User explicitly approved saving this proposal as a draft. No operational action was executed.' } }
    data.copilotDrafts.push(saved)
    return saved
  })
}
