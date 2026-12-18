export type ForeignCurrencyCode = 'USD' | 'EUR' | 'GBP' | 'AED'
export type CurrencyCode = 'PKR' | ForeignCurrencyCode
export type RecordProvenance = 'demo' | 'manual' | 'imported' | 'calculated' | 'estimated' | 'projected'

export interface BusinessProfile {
  id: string
  name: string
  countryCode: 'PK'
  baseCurrency: 'PKR'
  businessType: 'online_cod_clothing'
  snapshotDate: string
  provenance: 'demo'
  createdAt: string
  updatedAt: string
}

export interface Customer {
  id: string
  displayName: string
  phone?: string
  email?: string
  countryCode: 'PK'
  provenance: RecordProvenance
  createdAt: string
  updatedAt: string
}

export interface Product {
  id: string
  sku: string
  name: string
  currency: 'PKR'
  sellingPriceMinor: number
  purchaseCostMinor: number
  packagingCostMinor: number
  deliveryCostMinor: number
  otherVariableCostMinor: number
  totalVariableCostMinor: number
  openingStock: number
  physicalStock: number
  reservedStock: number
  reorderLevel: number
  active: boolean
  provenance: RecordProvenance
  updatedAt: string
}

export interface ProductCostHistory {
  id: string
  productId: string
  effectiveDate: string
  purchaseCostMinor: number
  packagingCostMinor: number
  deliveryCostMinor: number
  otherVariableCostMinor: number
  currency: 'PKR'
  source: RecordProvenance
}

export interface StockMovement {
  id: string
  productId: string
  quantity: number
  kind: 'reservation' | 'dispatch' | 'release' | 'sellable_return' | 'damaged_return' | 'adjustment'
  sourceKey: string
  occurredAt: string
  note: string
  provenance: RecordProvenance
}

export interface Order {
  id: string
  customerId?: string
  orderDate: string
  status: 'dispatched' | 'confirmed' | 'cancelled' | 'draft'
  paymentMethod: 'cod'
  currency: 'PKR'
  discountMinor: number
  shippingMinor: number
  grossTotalMinor: number
  expectedCourierFeeMinor: number
  expectedNetSettlementMinor: number
  provenance: RecordProvenance
  createdAt: string
  updatedAt: string
}

export interface OrderItem {
  id: string
  orderId: string
  productId: string
  quantity: number
  unitPriceMinor: number
  discountMinor: number
  lineTotalMinor: number
}

export interface Invoice {
  id: string
  orderId?: string
  invoiceNumber: string
  issueDate: string
  dueDate?: string
  status: 'draft' | 'issued' | 'unpaid' | 'partly_paid' | 'paid' | 'overdue' | 'cancelled'
  currency: 'PKR'
  discountMinor: number
  shippingMinor: number
  manualTaxMinor: number
  totalMinor: number
  paidMinor: number
  provenance: RecordProvenance
}

export interface InvoiceLine {
  id: string
  invoiceId: string
  productId?: string
  description: string
  quantity: number
  unitPriceMinor: number
  discountMinor: number
  lineTotalMinor: number
}

export interface PaymentRecord {
  id: string
  payerType: 'customer' | 'bank' | 'courier' | 'other'
  payerReference: string
  paidAt: string
  amountMinor: number
  currency: CurrencyCode
  method: 'bank_credit' | 'cash' | 'courier_settlement' | 'manual'
  sourceKey?: string
  provenance: RecordProvenance
}

export interface CourierSettlementLine {
  id: string
  courierName: string
  orderId?: string
  batchId?: string
  expectedNetMinor: number
  reportedNetMinor: number
  currency: 'PKR'
  settlementDate?: string
  status: 'reported' | 'missing' | 'partial' | 'matched' | 'issue'
  issueType?: 'unexpected_deduction' | 'duplicate' | 'missing' | 'unmatched'
  issueAmountMinor?: number
  sourceImportId?: string
  sourceWorksheet?: string
  sourceRow?: number
}

export interface SettlementBatch {
  id: string
  reference: string
  courierName: string
  reportedTotalMinor: number
  settlementDate?: string
  currency: 'PKR'
  provenance: RecordProvenance
}

export interface BankTransaction {
  id: string
  bankReference: string
  postedAt: string
  amountMinor: number
  currency: 'PKR'
  direction: 'credit' | 'debit'
  sourceImportId?: string
  sourceWorksheet?: string
  sourceRow?: number
  provenance: RecordProvenance
}

export interface BankAllocation {
  id: string
  bankTransactionId: string
  courierSettlementLineId?: string
  orderId?: string
  allocatedMinor: number
  currency: 'PKR'
  allocationType: 'combined' | 'partial' | 'manual' | 'demo'
}

export interface Expense {
  id: string
  date: string
  category: 'rent' | 'salaries' | 'utilities' | 'supplier' | 'other_fixed' | 'other'
  description: string
  amountMinor: number
  currency: 'PKR'
  recurrence?: 'monthly'
  status: 'planned' | 'paid' | 'overdue'
  provenance: RecordProvenance
}

export interface FinancialObligation {
  id: string
  name: string
  amountMinor: number
  currency: 'PKR'
  dueDate: string
  kind: 'supplier' | 'salary' | 'rent' | 'utility' | 'other_receivable' | 'other_payable'
  status: 'planned' | 'received' | 'paid' | 'overdue'
  certainty: 'actual' | 'expected' | 'planned' | 'estimated' | 'projection'
  sourceKey?: string
}

export interface ExportInvoice {
  id: string
  reference: string
  invoiceCurrency: ForeignCurrencyCode
  invoiceAmountMinor: number
  invoiceDate: string
  clientName?: string
  provider: string
  providerFeeMinor: number
  providerFeeCurrency?: ForeignCurrencyCode
  netPayoutMinor: number
  netPayoutCurrency: ForeignCurrencyCode
  referenceNumber?: string
  paymentDate?: string
  payoutDate?: string
  notes?: string
  supportingDocumentReferences?: string[]
  provenance: 'demo' | 'manual' | 'imported'
}

export interface FXPayout {
  id: string
  exportInvoiceId: string
  bankCreditMinor?: number
  bankCreditCurrency: 'PKR'
  receivedAt?: string
  benchmarkRateMinorPerUnit?: number
  benchmarkRateDate?: string
  benchmarkRateSource?: string
  realizedRateMinorPerUnit?: number
  benchmarkValueMinor?: number
  differenceAgainstBenchmarkMinor?: number
  providerReference?: string
  bankReference?: string
  provenance: 'demo' | 'manual' | 'imported'
}

export interface PRCRecord {
  id: string
  type: 'ePRC'
  reference: string
  status: 'demonstration_placeholder' | 'not_official' | 'documented' | 'missing'
  exportInvoiceId?: string
  evidenceDocumentId?: string
  note: string
}

export interface EvidenceDocument {
  id: string
  name: string
  reference?: string
  kind: 'bank_statement' | 'courier_report' | 'invoice' | 'provider_statement' | 'eprc_register' | 'other'
  fileName?: string
  isDemoPlaceholder: boolean
  uploadedAt?: string
  note?: string
}

export interface ImportBatch {
  id: string
  fileName: string
  format: 'csv' | 'xlsx' | 'xls' | 'json_backup'
  importedAt: string
  targetStore: 'courierSettlementLines' | 'bankTransactions' | 'reconciliationIssues'
  rowCount: number
  acceptedRowCount: number
  rejectedRowCount: number
  duplicateRowCount: number
  worksheetName?: string
  headerRow: number
  fileSizeBytes: number
  status: 'preview' | 'confirmed' | 'failed' | 'restored'
  rejectedRows?: Array<{ sourceRow: number; reason: string }>
}

export interface ReconciliationIssue {
  id: string
  type: 'unexpected_courier_deduction' | 'bank_outstanding' | 'duplicate_entry' | 'unmatched_bank' | 'unmatched_courier' | 'unexplained_difference'
  orderId?: string
  bankTransactionId?: string
  courierSettlementLineId?: string
  amountMinor: number
  currency: 'PKR'
  stage: 'courier_to_order' | 'bank_to_courier' | 'bank_to_order'
  status: 'open' | 'resolved' | 'accepted'
  explanation: string
}

export interface ProfitabilityPlan {
  id: string
  name: string
  currency: 'PKR'
  monthlyFixedCostMinor: number
  targetOperatingProfitMinor: number
  weightedAverageSellingPriceMinor: number
  weightedAverageVariableCostMinor: number
  weightedAverageContributionMinor: number
  contributionMarginBasisPoints: number
  breakEvenEquivalentUnits: number
  breakEvenRevenueMinor: number
  targetProfitEquivalentUnits: number
  exactWholeProductMix: Array<{ productId: string; quantity: number }>
  breakEvenWholeProductMix: Array<{ productId: string; quantity: number }>
  provenance: 'demo' | 'manual'
}

export interface CashFlowScenario {
  id: string
  name: string
  currency: 'PKR'
  snapshotDate: string
  openingCashMinor: number
  horizonDays: number
  closingCashMinor: number
  kind: 'base' | 'stress'
  changes: Array<{ kind: 'delay_inflow' | 'add_expense'; obligationId?: string; date: string; amountMinor: number }>
  provenance: 'demo' | 'manual'
}

export interface SharedBusinessData {
  businessProfiles: BusinessProfile[]
  customers: Customer[]
  products: Product[]
  productCostHistory: ProductCostHistory[]
  stockMovements: StockMovement[]
  orders: Order[]
  orderItems: OrderItem[]
  invoices: Invoice[]
  invoiceLines: InvoiceLine[]
  paymentRecords: PaymentRecord[]
  courierSettlementLines: CourierSettlementLine[]
  settlementBatches: SettlementBatch[]
  bankTransactions: BankTransaction[]
  bankAllocations: BankAllocation[]
  expenses: Expense[]
  financialObligations: FinancialObligation[]
  exportInvoices: ExportInvoice[]
  fxPayouts: FXPayout[]
  prcRecords: PRCRecord[]
  evidenceDocuments: EvidenceDocument[]
  importBatches: ImportBatch[]
  reconciliationIssues: ReconciliationIssue[]
  profitabilityPlans: ProfitabilityPlan[]
  cashFlowScenarios: CashFlowScenario[]
}
