import * as XLSX from 'xlsx'
import Papa from 'papaparse'

export const MAX_IMPORT_SIZE = 10 * 1024 * 1024
export type ImportTarget = 'courierSettlementLines' | 'bankTransactions'
export type ImportRow = Record<string, unknown>

export interface ParsedImport {
  fileName: string
  format: 'csv' | 'xlsx' | 'xls'
  worksheetNames: string[]
  worksheets: Record<string, ImportRow[]>
  worksheetMatrices: Record<string, unknown[][]>
  fileSizeBytes: number
}

export interface PreviewRow {
  sourceRow: number
  values: Record<string, unknown>
  accepted: boolean
  duplicate: boolean
  errors: string[]
}

function extension(fileName: string): 'csv' | 'xlsx' | 'xls' {
  const ext = fileName.split('.').pop()?.toLowerCase()
  if (ext === 'csv') return 'csv'
  if (ext === 'xlsx') return 'xlsx'
  if (ext === 'xls') return 'xls'
  throw new Error('Only .xlsx, .xls and .csv files are accepted.')
}

function hasMagicType(bytes: Uint8Array, format: 'csv' | 'xlsx' | 'xls'): boolean {
  if (format === 'xlsx') return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04
  if (format === 'xls') return bytes.length >= 8
    && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
  return true
}

function parseCsvMatrix(text: string): unknown[][] {
  const parsed = Papa.parse<unknown[]>(text, { skipEmptyLines: 'greedy' })
  if (parsed.errors.length) {
    const first = parsed.errors[0]
    throw new Error(`CSV could not be read safely: ${first.message}`)
  }
  if(parsed.data.length>25000 || parsed.data.some(row=>row.length>100)) throw new Error('Import up to 25,000 rows and 100 columns at a time.')
  return parsed.data
}

export async function parseImportFile(file: File): Promise<ParsedImport> {
  if (file.size > MAX_IMPORT_SIZE) throw new Error('The upload limit is 10 MB. Choose a smaller file.')

  const format = extension(file.name)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!hasMagicType(bytes, format)) throw new Error(`The file contents do not match a valid ${format.toUpperCase()} file.`)

  if (format === 'csv') {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (text.includes('\0')) throw new Error('The CSV contains binary data and was rejected.')
    const matrix = parseCsvMatrix(text)
    return {
      fileName: file.name,
      format,
      worksheetNames: ['CSV'],
      worksheets: { CSV: matrixToObjects(matrix, 0) },
      worksheetMatrices: { CSV: matrix },
      fileSizeBytes: file.size,
    }
  }

  const workbook = XLSX.read(bytes, {
    type: 'array',
    cellDates: true,
    cellFormula: true,
    cellHTML: false,
    cellStyles: false,
    bookVBA: true,
  })

  if ((workbook as unknown as { vbaraw?: unknown }).vbaraw) throw new Error('This workbook contains VBA/macros. Macro-containing workbooks are not accepted.')

  const worksheets: Record<string, ImportRow[]> = {}
  const worksheetMatrices: Record<string, unknown[][]> = {}
  if(workbook.SheetNames.length>25) throw new Error('Import up to 25 sheets at a time.')
  let cells=0
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName]
    const reference=sheet['!ref']
    if(reference){
      const range=XLSX.utils.decode_range(reference)
      const rows=range.e.r-range.s.r+1, columns=range.e.c-range.s.c+1
      cells+=rows*columns
      if(rows>25000 || columns>100 || cells>1000000) throw new Error('Workbook is too large. Split it into smaller files.')
    }
    let formulaFound = false
    Object.values(sheet).forEach((cell) => {
      if (cell && typeof cell === 'object' && 'f' in cell) formulaFound = true
    })
    if (formulaFound) throw new Error(`Worksheet "${sheetName}" contains formulas. Values and formulas will not be evaluated; remove formulas and upload the saved values.`)

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '', blankrows: false })
    worksheetMatrices[sheetName] = matrix
    worksheets[sheetName] = matrixToObjects(matrix, 0)
  }

  if (!workbook.SheetNames.length) throw new Error('The workbook contains no worksheets.')
  return { fileName: file.name, format, worksheetNames: workbook.SheetNames, worksheets, worksheetMatrices, fileSizeBytes: file.size }
}

export function matrixToObjects(matrix: unknown[][], headerRowIndex: number): ImportRow[] {
  if (!matrix.length) return []
  const headers = (matrix[headerRowIndex] ?? []).map((header, index) => String(header ?? '').trim() || `Column ${index + 1}`)
  return matrix.slice(headerRowIndex + 1).map((row) => {
    const object: ImportRow = {}
    headers.forEach((header, index) => { object[header] = row[index] ?? '' })
    return object
  })
}

export function getHeaderRows(matrix: unknown[][]): string[] {
  return matrix.slice(0, 20).map((row, index) => `Row ${index + 1}: ${(row ?? []).slice(0, 8).map((value) => String(value ?? '')).join(' | ')}`)
}

export function normalizeHeader(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

export function guessMappings(headers: string[], target: ImportTarget): Record<string, string> {
  const mappings: Record<string, string> = {}
  const required = target === 'courierSettlementLines'
    ? ['order_id', 'reported_net', 'expected_net', 'currency', 'courier_name', 'settlement_date', 'batch_reference', 'tracking_number', 'consignment_number', 'settlement_reference', 'actual_courier_fee', 'actual_return_fee']
    : ['bank_reference', 'posted_date', 'amount', 'currency', 'direction', 'settlement_reference']

  headers.forEach((header) => {
    const normalized = normalizeHeader(header)
    if (required.includes(normalized)) mappings[header] = normalized
  })
  return mappings
}

export function parseMinorAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const numeric = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim())
  if (!Number.isFinite(numeric)) return null
  return Math.round(numeric * 100)
}

export function normalizeDate(value: unknown): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return value.toISOString().slice(0, 10)
  }
  if (typeof value === 'number') {
    const date = XLSX.SSF.parse_date_code(value)
    if (!date) return null
    return `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`
  }
  const text = String(value ?? '').trim()
  if (!text) return null
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null
  if (iso) return iso
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10)
}

export function stringReference(value: unknown): string {
  if (typeof value === 'number') return String(value)
  return String(value ?? '').trim()
}

export type ImportTemplateType = 'orders' | 'courierSettlementLines' | 'bankTransactions'

export const STANDARD_IMPORT_HEADERS: Record<ImportTemplateType, string[]> = {
  orders: ['order_id', 'order_date', 'customer_reference', 'product_sku', 'quantity', 'unit_price', 'currency', 'discount', 'shipping', 'order_status', 'tracking_number', 'consignment_number', 'courier_partner', 'dispatch_date', 'delivery_date'],
  courierSettlementLines: ['order_id', 'expected_net', 'reported_net', 'currency', 'courier_name', 'settlement_date', 'batch_reference', 'tracking_number', 'consignment_number', 'settlement_reference', 'actual_courier_fee', 'actual_return_fee'],
  bankTransactions: ['bank_reference', 'posted_date', 'amount', 'currency', 'direction', 'settlement_reference'],
}

export function createStandardImportCsv(type: ImportTemplateType): string {
  const headers = STANDARD_IMPORT_HEADERS[type]
  const example = type === 'orders'
    ? ['O-101', '2026-12-17', '00101', 'SH-BLK', '2', '2500', 'PKR', '0', '0', 'dispatched', '', '', 'Demo Courier', '2026-12-17', '']
    : type === 'courierSettlementLines'
      ? ['O-101', '4750', '4750', 'PKR', 'Demo Courier', '2026-12-17', 'COD-DEMO-DEC-2026', '', '', '', '', '']
      : ['B-01', '2026-12-17', '11000', 'PKR', 'credit', '']
  return `${headers.join(',')}\r\n${example.join(',')}\r\n`
}

export function downloadStandardImportTemplate(type: ImportTemplateType): void {
  const blob = new Blob([createStandardImportCsv(type)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `karobar-iq-${type}-template.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

