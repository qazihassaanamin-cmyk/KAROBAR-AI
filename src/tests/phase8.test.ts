import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { calculateFxPayout } from '../domain/fxtrace'
import { createDemoBusinessData } from '../data/demoData'
import { deleteFxRecord, saveFxRecord } from '../services/fxRepository'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import { validateSharedBusinessData } from '../services/backup'
import type { FxRecordDraft } from '../services/fxRepository'

beforeEach(async () => {
  await replaceAllBusinessData(createDemoBusinessData())
})

const invoiceDraft = (overrides: Partial<FxRecordDraft> = {}): FxRecordDraft => ({
  invoiceNumber: 'INV-FX-NEW',
  invoiceDate: '2026-12-18',
  clientName: 'Example Client',
  invoiceCurrency: 'USD',
  invoiceAmountMinor: 100000,
  provider: 'Example Provider',
  providerFeeMinor: 2500,
  payoutDate: '2026-12-18',
  bankCreditMinor: 27000000,
  bankCreditDate: '2026-12-19',
  benchmarkRateMinorPerUnit: 28000,
  benchmarkRateDate: '2026-12-18',
  benchmarkRateSource: 'User-entered reference',
  providerReference: 'PROVIDER-NEW',
  bankReference: 'BANK-NEW',
  eprcReference: 'MANUAL-REF-NEW',
  eprcStatus: 'documented',
  eprcNote: '',
  notes: 'Example note',
  supportingDocumentReferences: ['statement.pdf'],
  ...overrides,
})

describe('Phase 8 FXTRACE calculations', () => {
  it('calculates the documented USD demo payout and benchmark comparison', () => {
    const result = calculateFxPayout({
      invoiceCurrency: 'USD',
      invoiceAmountMinor: 100000,
      providerFeeMinor: 2500,
      bankCreditMinor: 27000000,
      benchmarkRateMinorPerUnit: 28000,
    })

    expect(result).toEqual({
      valid: true,
      calculation: {
        netPayoutMinor: 97500,
        realizedRateMinorPerUnit: 27692,
        benchmarkValueMinor: 27300000,
        differenceAgainstBenchmarkMinor: 300000,
      },
    })
  })

  it('calculates the same net payout for supported EUR, GBP and AED invoices', () => {
    for (const invoiceCurrency of ['EUR', 'GBP', 'AED']) {
      const result = calculateFxPayout({ invoiceCurrency, invoiceAmountMinor: 10000, providerFeeMinor: 1000 })
      expect(result.valid && result.calculation.netPayoutMinor).toBe(9000)
    }
  })

  it('keeps rate and bank comparison unavailable when the bank credit is missing', () => {
    const result = calculateFxPayout({
      invoiceCurrency: 'USD',
      invoiceAmountMinor: 100000,
      providerFeeMinor: 2500,
      benchmarkRateMinorPerUnit: 28000,
    })

    expect(result).toEqual({
      valid: true,
      calculation: {
        netPayoutMinor: 97500,
        realizedRateMinorPerUnit: null,
        benchmarkValueMinor: 27300000,
        differenceAgainstBenchmarkMinor: null,
      },
    })
  })

  it('rejects unsupported currencies, invalid amounts, fees and rates', () => {
    expect(calculateFxPayout({ invoiceCurrency: 'CAD', invoiceAmountMinor: 10000, providerFeeMinor: 0 }).valid).toBe(false)
    expect(calculateFxPayout({ invoiceCurrency: 'USD', invoiceAmountMinor: 0, providerFeeMinor: 0 }).valid).toBe(false)
    expect(calculateFxPayout({ invoiceCurrency: 'USD', invoiceAmountMinor: 1000, providerFeeMinor: 1000 }).valid).toBe(false)
    expect(calculateFxPayout({ invoiceCurrency: 'USD', invoiceAmountMinor: 1000, providerFeeMinor: -1 }).valid).toBe(false)
    expect(calculateFxPayout({ invoiceCurrency: 'USD', invoiceAmountMinor: 1000, providerFeeMinor: 0, benchmarkRateMinorPerUnit: 0 }).valid).toBe(false)
    expect(calculateFxPayout({ invoiceCurrency: 'USD', invoiceAmountMinor: 1000, providerFeeMinor: 0, bankCreditMinor: -1 }).valid).toBe(false)
  })
})

describe('Phase 8 FXTRACE shared records', () => {
  it('saves an invoice before bank credit and persists all entered references', async () => {
    await saveFxRecord(invoiceDraft({ bankCreditMinor: null, bankCreditDate: '' }))
    const data = await getAllBusinessData()
    const invoice = data.exportInvoices.find((record) => record.reference === 'INV-FX-NEW')
    const payout = data.fxPayouts.find((record) => record.exportInvoiceId === invoice?.id)
    const prc = data.prcRecords.find((record) => record.exportInvoiceId === invoice?.id)

    expect(invoice).toMatchObject({
      reference: 'INV-FX-NEW',
      invoiceCurrency: 'USD',
      invoiceAmountMinor: 100000,
      providerFeeMinor: 2500,
      netPayoutMinor: 97500,
      supportingDocumentReferences: ['statement.pdf'],
      notes: 'Example note',
    })
    expect(payout?.bankCreditMinor).toBeUndefined()
    expect(payout?.realizedRateMinorPerUnit).toBeUndefined()
    expect(prc).toMatchObject({ reference: 'MANUAL-REF-NEW', status: 'documented' })
  })

  it('edits an existing FX record and updates its linked payout and ePRC records', async () => {
    await saveFxRecord(invoiceDraft({
      id: 'export-demo-001',
      invoiceNumber: 'FX-DEMO-001',
      invoiceAmountMinor: 120000,
      providerFeeMinor: 3000,
      bankCreditMinor: 30000000,
      benchmarkRateMinorPerUnit: 29000,
      eprcReference: 'UPDATED-MANUAL-REF',
    }))
    const data = await getAllBusinessData()

    expect(data.exportInvoices).toHaveLength(1)
    expect(data.exportInvoices[0].netPayoutMinor).toBe(117000)
    expect(data.exportInvoices[0].referenceNumber).toBe('DEMO-FX-REFERENCE')
    expect(data.fxPayouts[0]).toMatchObject({ bankCreditMinor: 30000000, benchmarkRateMinorPerUnit: 29000 })
    expect(data.prcRecords[0]).toMatchObject({ reference: 'UPDATED-MANUAL-REF', status: 'documented' })
  })

  it('rejects invalid currencies, duplicate invoice numbers and missing bank-credit dates', async () => {
    await expect(saveFxRecord(invoiceDraft({ invoiceCurrency: 'CAD' }))).rejects.toThrow('currency')
    await expect(saveFxRecord(invoiceDraft({ invoiceNumber: 'FX-DEMO-001' }))).rejects.toThrow('already recorded')
    await expect(saveFxRecord(invoiceDraft({ bankCreditDate: '' }))).rejects.toThrow('bank credit date')
  })

  it('removes an invoice with its linked payout and ePRC entry', async () => {
    await deleteFxRecord('export-demo-001')
    const data = await getAllBusinessData()
    expect(data.exportInvoices).toHaveLength(0)
    expect(data.fxPayouts).toHaveLength(0)
    expect(data.prcRecords).toHaveLength(0)
    expect(data.evidenceDocuments.some((document) => document.id === 'evidence-demo-prc')).toBe(false)
  })

  it('validates expanded FX currencies but rejects unsupported invoice currencies in shared data', () => {
    const data = createDemoBusinessData()
    data.exportInvoices[0].invoiceCurrency = 'EUR'
    data.exportInvoices[0].providerFeeCurrency = 'EUR'
    data.exportInvoices[0].netPayoutCurrency = 'EUR'
    expect(validateSharedBusinessData(data).exportInvoices[0].invoiceCurrency).toBe('EUR')

    const invalidData = {
      ...data,
      exportInvoices: [{ ...data.exportInvoices[0], invoiceCurrency: 'CAD' }],
    }
    expect(() => validateSharedBusinessData(invalidData)).toThrow('unsupported corrupted records')

    const mismatchedData = {
      ...data,
      exportInvoices: [{ ...data.exportInvoices[0], providerFeeCurrency: 'USD' }],
    }
    expect(() => validateSharedBusinessData(mismatchedData)).toThrow('unsupported corrupted records')
  })
})
