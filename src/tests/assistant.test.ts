import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { describeCopilotContext, executeCopilotTools, selectCopilotTools } from '../domain/copilotTools'
import { approveCopilotDraft, validateCopilotDraft } from '../services/copilotDrafts'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import type { SharedBusinessData } from '../types/data'

const emptyData = (): SharedBusinessData => {
  const data = createDemoBusinessData()
  data.orders = []
  data.orderItems = []
  data.products = []
  data.productVariants = []
  data.stockBalances = []
  data.invoices = []
  data.supplierBills = []
  data.customers = []
  data.suppliers = []
  data.courierSettlementLines = []
  data.reconciliationIssues = []
  data.sourceDocuments = []
  data.exportInvoices = []
  return data
}

beforeEach(async () => replaceAllBusinessData(createDemoBusinessData()))

describe('general + workspace assistant tools', () => {
  it('does not force general questions into preset business topics', () => {
    expect(selectCopilotTools('Explain compound interest using a simple example')).toEqual([])
    const data = emptyData()
    data.businessProfiles = []
    expect(executeCopilotTools(data, 'Write a friendly thank-you note')).toEqual([])
    expect(describeCopilotContext([], false)).toMatch(/Shop records unavailable/)
  })

  it('clearly labels when business facts are being used', () => {
    expect(describeCopilotContext(['settlement_issues', 'courier_variance'], true)).toBe('Answer based on relevant saved shop records.')
    expect(describeCopilotContext([], true)).toBe('General answer · no shop records shared')
  })

  it('understands everyday shopkeeper questions and covers urgent actions across the shop', () => {
    expect(selectCopilotTools('Will I have enough cash?')).toContain('cash_forecast')
    expect(selectCopilotTools('What do I owe suppliers?')).toContain('receivables_payables')
    expect(selectCopilotTools('Which items make the most profit?')).toContain('sku_margins')
    expect(selectCopilotTools('Which products sell best?')).toContain('top_products')
    expect(selectCopilotTools('Which courier payments are missing?')).toContain('settlement_issues')
    expect(selectCopilotTools('What are my three most urgent actions today?')).toEqual([
      'sales_summary', 'reorder_needs', 'cash_forecast', 'receivables_payables', 'settlement_issues', 'sku_margins',
    ])
  })

  it('selects and runs domain-backed business tools with source record IDs', () => {
    const data = createDemoBusinessData()
    expect(selectCopilotTools('Summarize sales and show the top products')).toEqual(['top_products', 'sales_summary'])
    const results = executeCopilotTools(data, 'Summarize sales and show the top products')
    expect(results.map((result) => result.tool)).toEqual(['top_products', 'sales_summary'])
    expect(results.flatMap((result) => result.facts).some((fact) => fact.value.includes('O-101'))).toBe(true)
    expect(results.flatMap((result) => result.sources).some((source) => source.path === '/')).toBe(true)
  })

  it('applies a follow-up date modifier to application-calculated sales windows', () => {
    const data = createDemoBusinessData()
    const currentWindow = executeCopilotTools(data, 'Summarize sales')[0].facts.find((fact) => fact.label === 'Sales window')?.value
    const followUpWindow = executeCopilotTools(data, 'Summarize sales last month')[0].facts.find((fact) => fact.label === 'Sales window')?.value
    expect(followUpWindow).toBeTruthy()
    expect(followUpWindow).not.toBe(currentWindow)
    expect(followUpWindow?.split(' through ')[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('reports missing workspace data rather than fabricating a result', () => {
    const results = executeCopilotTools(emptyData(), 'What were our sales and what should I reorder?')
    expect(results.some((result) => result.facts.some((fact) => /no qualifying sales|no variant|no.*records/i.test(fact.value)))).toBe(true)
  })

  it('returns a safe tool error result when a domain calculation fails', () => {
    const data = createDemoBusinessData()
    data.orders = null as unknown as SharedBusinessData['orders']
    const result = executeCopilotTools(data, 'Summarize sales')[0]
    expect(result.facts[0].value).toMatch(/unavailable/i)
  })
})

describe('approved assistant drafts', () => {
  it('validates, previews, and saves an auditable product draft only after explicit approval', async () => {
    const data = createDemoBusinessData()
    const preview = validateCopilotDraft(data, 'product_setup', {
      title: 'Winter wool scarf', sku: 'SCARF-WOOL-01', name: 'Wool scarf', sellingPriceMinor: 250000,
      purchaseCostMinor: 120000, packagingCostMinor: 5000, deliveryCostMinor: 0, otherVariableCostMinor: 0, reorderLevel: 8,
    })
    expect(preview.payload.sku).toBe('SCARF-WOOL-01')
    await expect(approveCopilotDraft(preview, false)).rejects.toThrow(/approval/i)
    const productsBefore = data.products.length
    expect((await getAllBusinessData()).copilotDrafts ?? []).toHaveLength(0)
    const saved = await approveCopilotDraft(preview, true)
    const after = await getAllBusinessData()
    expect(saved.status).toBe('approved_draft')
    expect(saved.approvalAudit.action).toBe('approved_draft')
    expect(after.copilotDrafts).toContainEqual(expect.objectContaining({ id: saved.id, kind: 'product_setup' }))
    expect(after.products).toHaveLength(productsBefore)
  })

  it('rejects unknown SKU and purchase-order references before preview approval', () => {
    const data = createDemoBusinessData()
    expect(() => validateCopilotDraft(data, 'purchase_order', {
      title: 'Unsupported purchase', supplierId: 'missing-supplier', locationId: 'missing-location', orderDate: '2026-12-19',
      lines: [{ variantId: 'missing-variant', orderedQty: 1, unitCostMinor: 100 }],
    })).toThrow(/supplier/i)
    expect(() => validateCopilotDraft(data, 'product_setup', {
      title: 'Duplicate product', sku: data.products[0].sku, name: 'Duplicate', sellingPriceMinor: 2000, purchaseCostMinor: 1000,
    })).toThrow(/already exists/i)
  })

  it('validates customer and supplier-bill proposals before they can be approved', () => {
    const data = createDemoBusinessData()
    const customer = validateCopilotDraft(data, 'customer_setup', { title: 'New customer', displayName: 'North Market' })
    expect(customer.payload).toEqual({ displayName: 'North Market' })
    const supplier = { id: 'draft-supplier-1', name: 'Fabric Supplier', openingBalanceMinor: 0, provenance: 'manual' as const, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' }
    data.suppliers = [supplier]
    data.supplierBills = [{ id: 'prior-bill', supplierId: supplier.id, billNumber: 'PRIOR-01', issueDate: '2026-12-01', amountMinor: 10000, currency: 'PKR', status: 'unpaid', provenance: 'manual', createdAt: supplier.createdAt, updatedAt: supplier.updatedAt }]
    const bill = validateCopilotDraft(data, 'supplier_bill', {
      title: 'December fabric bill', supplierId: supplier.id, billNumber: 'FAB-DEC-01',
      issueDate: '2026-12-18', dueDate: '2026-12-30', amountMinor: 125000, currency: 'PKR',
    })
    expect(bill.payload).toMatchObject({ supplierId: supplier.id, billNumber: 'FAB-DEC-01', amountMinor: 125000, currency: 'PKR' })
    expect(() => validateCopilotDraft(data, 'supplier_bill', {
      title: 'Invalid bill', supplierId: supplier.id, billNumber: data.supplierBills[0]?.billNumber ?? '',
      issueDate: '2026-12-18', amountMinor: 125000, currency: 'CAD',
    })).toThrow(/bill number|currency/i)
  })
})
