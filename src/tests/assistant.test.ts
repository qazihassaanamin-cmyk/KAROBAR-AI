import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { executeCopilotTools, selectCopilotTools } from '../domain/copilotTools'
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
  })

  it('selects and runs domain-backed business tools with source record IDs', () => {
    const data = createDemoBusinessData()
    expect(selectCopilotTools('Summarize sales and show the top products')).toEqual(['top_products', 'sales_summary'])
    const results = executeCopilotTools(data, 'Summarize sales and show the top products')
    expect(results.map((result) => result.tool)).toEqual(['top_products', 'sales_summary'])
    expect(results.flatMap((result) => result.facts).some((fact) => fact.value.includes('O-101'))).toBe(true)
    expect(results.flatMap((result) => result.sources).some((source) => source.path === '/')).toBe(true)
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
})
