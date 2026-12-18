import 'fake-indexeddb/auto'
import * as XLSX from 'xlsx'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoBusinessData } from '../data/demoData'
import { getAllBusinessData, replaceAllBusinessData } from '../services/database'
import { normalizeDate, parseMinorAmount, stringReference, createStandardImportCsv, parseImportFile } from '../services/importService'
import { calculateReconciliationSummary } from '../domain/settlement'
import { createBankAllocation, importBankRows, importCourierRows } from '../services/settlementRepository'
import type { ImportBatch } from '../types/data'

beforeEach(async () => {
  await replaceAllBusinessData(createDemoBusinessData())
})

const batch = (targetStore: 'courierSettlementLines' | 'bankTransactions', id: string): ImportBatch => ({
  id,
  fileName: 'standard.csv',
  format: 'csv',
  importedAt: '2026-12-18T00:00:00.000Z',
  targetStore,
  rowCount: 1,
  acceptedRowCount: 1,
  rejectedRowCount: 0,
  duplicateRowCount: 0,
  worksheetName: 'CSV',
  headerRow: 1,
  fileSizeBytes: 100,
  status: 'confirmed',
})

describe('Phase 4 imports and reconciliation', () => {
  it('parses minor amounts, ISO/Excel dates and preserved references', () => {
    expect(parseMinorAmount('14,250.50')).toBe(1425050)
    expect(parseMinorAmount('not a number')).toBeNull()
    expect(normalizeDate('2026-12-17')).toBe('2026-12-17')
    expect(normalizeDate(new Date('2026-12-17T00:00:00.000Z'))).toBe('2026-12-17')
    expect(stringReference('00101')).toBe('00101')
  })

  it('calculates the exact demo reconciliation stages without double counting', () => {
    const data = createDemoBusinessData()
    const summary = calculateReconciliationSummary(data)

    expect(summary.expectedMinor).toBe(1475000)
    expect(summary.courierReportedMinor).toBe(1425000)
    expect(summary.bankReceivedMinor).toBe(1400000)
    expect(summary.unexpectedCourierDeductionMinor).toBe(50000)
    expect(summary.bankOutstandingMinor).toBe(25000)
    expect(summary.totalDifferenceMinor).toBe(75000)
  })

  it('imports courier and bank records once and keeps source provenance', async () => {
    const courierBatch = batch('courierSettlementLines', 'import-courier-test')
    await importCourierRows([{
      orderId: 'O-NEW', courierName: 'Imported Courier', expectedNetMinor: 100000,
      reportedNetMinor: 97500, settlementDate: '2026-12-18',
      sourceImportId: courierBatch.id, sourceWorksheet: 'Settlements', sourceRow: 2,
    }], courierBatch)

    const bankBatch = batch('bankTransactions', 'import-bank-test')
    await importBankRows([{
      bankReference: 'B-NEW', postedDate: '2026-12-18', amountMinor: 97500,
      currency: 'PKR', direction: 'credit', sourceImportId: bankBatch.id,
      sourceWorksheet: 'Bank', sourceRow: 3,
    }], bankBatch)

    const data = await getAllBusinessData()
    expect(data.courierSettlementLines.find((line) => line.orderId === 'O-NEW')?.sourceRow).toBe(2)
    expect(data.bankTransactions.find((transaction) => transaction.bankReference === 'B-NEW')?.sourceWorksheet).toBe('Bank')
    expect(data.importBatches).toHaveLength(2)
  })

  it('supports one bank transaction covering multiple allocations', async () => {
    await importBankRows([{
      bankReference: 'B-MULTI', postedDate: '2026-12-18', amountMinor: 200000,
      currency: 'PKR', direction: 'credit', sourceImportId: 'import-multi', sourceWorksheet: 'Bank', sourceRow: 2,
    }], batch('bankTransactions', 'import-multi'))
    const courierBatch = batch('courierSettlementLines', 'import-multi-lines')
    await importCourierRows([
      { orderId: 'O-MULTI-1', courierName: 'Imported Courier', expectedNetMinor: 100000, reportedNetMinor: 100000, sourceImportId: courierBatch.id, sourceWorksheet: 'S', sourceRow: 2 },
      { orderId: 'O-MULTI-2', courierName: 'Imported Courier', expectedNetMinor: 100000, reportedNetMinor: 100000, sourceImportId: courierBatch.id, sourceWorksheet: 'S', sourceRow: 3 },
    ], courierBatch)

    const data = await getAllBusinessData()
    const bank = data.bankTransactions.find((transaction) => transaction.bankReference === 'B-MULTI')!
    const lineA = data.courierSettlementLines.find((line) => line.orderId === 'O-MULTI-1')!
    const lineB = data.courierSettlementLines.find((line) => line.orderId === 'O-MULTI-2')!
    await createBankAllocation(bank.id, lineA.id, 'O-MULTI-1', 100000)
    await createBankAllocation(bank.id, lineB.id, 'O-MULTI-2', 100000)

    const reloaded = await getAllBusinessData()
    const allocations = reloaded.bankAllocations.filter((allocation) => allocation.bankTransactionId === bank.id)
    expect(allocations).toHaveLength(2)
    expect(allocations.reduce((sum, allocation) => sum + allocation.allocatedMinor, 0)).toBe(200000)
  })

  it('rejects an allocation that would exceed a bank transaction', async () => {
    await expect(createBankAllocation('bank-b02', 'courier-o103', 'O-103', 400000)).rejects.toThrow('exceed')
  })

  it('does not create duplicate courier or bank records during a repeated import', async () => {
    const courierBatch = batch('courierSettlementLines', 'import-repeat-courier')
    const courierRow = { orderId: 'O-RPT', courierName: 'Courier', expectedNetMinor: 10000, reportedNetMinor: 9500, sourceImportId: courierBatch.id, sourceWorksheet: 'Sheet', sourceRow: 2 }
    await importCourierRows([courierRow], courierBatch)
    await importCourierRows([courierRow], courierBatch)

    const bankBatch = batch('bankTransactions', 'import-repeat-bank')
    const bankRow = { bankReference: 'B-RPT', postedDate: '2026-12-18', amountMinor: 9500, currency: 'PKR' as const, direction: 'credit' as const, sourceImportId: bankBatch.id, sourceWorksheet: 'Bank', sourceRow: 2 }
    await importBankRows([bankRow], bankBatch)
    await importBankRows([bankRow], bankBatch)

    const data = await getAllBusinessData()
    expect(data.courierSettlementLines.filter((line) => line.orderId === 'O-RPT')).toHaveLength(1)
    expect(data.bankTransactions.filter((transaction) => transaction.bankReference === 'B-RPT')).toHaveLength(1)
  })

  it('creates standard CSV templates with the required headers', () => {
    expect(createStandardImportCsv('orders')).toContain('order_id,order_date,customer_reference')
    expect(createStandardImportCsv('courierSettlementLines')).toContain('order_id,expected_net,reported_net,currency')
    expect(createStandardImportCsv('bankTransactions')).toContain('bank_reference,posted_date,amount,currency,direction')
  })

  it('parses CSV and preserves a leading-zero text reference', async () => {
    const csv = 'bank_reference,posted_date,amount,currency,direction\r\n00101,2026-12-17,11000,PKR,credit\r\n'
    const file = new File([csv], 'bank.csv', { type: 'text/csv' })
    const parsed = await parseImportFile(file)

    expect(parsed.format).toBe('csv')
    expect(parsed.worksheetNames).toEqual(['CSV'])
    expect(parsed.worksheets.CSV[0].bank_reference).toBe('00101')
  })

  it('parses XLSX and selects the requested worksheet', async () => {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['bank_reference', 'posted_date', 'amount', 'currency', 'direction'], ['00102', '2026-12-17', 3000, 'PKR', 'credit']]), 'BankData')
    const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
    const file = new File([bytes], 'bank.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const parsed = await parseImportFile(file)

    expect(parsed.format).toBe('xlsx')
    expect(parsed.worksheetNames).toContain('BankData')
    expect(parsed.worksheets.BankData[0].bank_reference).toBe('00102')
  })

  it('parses XLS files through the SheetJS import pipeline when supported', async () => {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['bank_reference', 'posted_date', 'amount', 'currency', 'direction'], ['00103', '2026-12-17', 250, 'PKR', 'credit']]), 'LegacyBank')
    let bytes: ArrayBuffer
    try {
      bytes = XLSX.write(workbook, { bookType: 'xls', type: 'array' }) as ArrayBuffer
    } catch (error) {
      throw new Error(`XLS writing is not available in this test library: ${error instanceof Error ? error.message : 'unknown error'}`, { cause: error })
    }
    const parsed = await parseImportFile(new File([bytes], 'bank.xls', { type: 'application/vnd.ms-excel' }))

    expect(parsed.format).toBe('xls')
    expect(parsed.worksheetNames).toContain('LegacyBank')
    expect(parsed.worksheets.LegacyBank[0].bank_reference).toBe('00103')
  })

  it('rejects spreadsheet formulas and oversized files', async () => {
    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet([['amount'], [100]])
    sheet.A2 = { t: 'n', f: 'SUM(1,99)', v: 100 }
    XLSX.utils.book_append_sheet(workbook, sheet, 'FormulaSheet')
    const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
    await expect(parseImportFile(new File([bytes], 'formula.xlsx'))).rejects.toThrow('contains formulas')

    const oversized = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'too-large.csv', { type: 'text/csv' })
    await expect(parseImportFile(oversized)).rejects.toThrow('10 MB')
  })
})
