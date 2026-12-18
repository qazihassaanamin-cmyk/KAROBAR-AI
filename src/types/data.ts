export type ForeignCurrencyCode = 'USD' | 'EUR' | 'GBP' | 'AED'
export type CurrencyCode = 'PKR' | ForeignCurrencyCode
export type RecordProvenance = 'demo' | 'manual' | 'imported' | 'calculated' | 'estimated' | 'projected'

export interface BusinessProfile {
  id: string
  name: string
  countryCode: 'PK'
  baseCurrency: 'PKR'
  businessType: string
  snapshotDate: string
  /** Minimum cash buffer for low-balance warnings (PKR minor units). */
  minCashBufferMinor?: number
  provenance: 'demo' | 'manual'
  createdAt: string
  updatedAt: string
}

export interface Customer {
  id: string
  displayName: string
  phone?: string
  email?: string
  countryCode: 'PK'
  /** Opening balance the customer owes (positive = customer owes the business). */
  openingBalanceMinor?: number
  openingDueDate?: string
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
  /** Optional landed-cost components (all PKR minor units per unit unless noted). */
  landedCost?: ProductLandedCost
  /** Inventory cost valuation method (default moving weighted average). */
  costMethod?: InventoryCostMethod
  /** Estimated average return rate for this SKU (0–100), if configured by the user. */
  estimatedReturnRatePercent?: number
  /** Estimated return handling / damaged-stock cost per returned unit (minor units). */
  returnCostMinor?: number
  damagedStockLossMinor?: number
  /** Whether the deliveryCostMinor already includes courier charges (avoids double counting). */
  deliveryIncludesCourier?: boolean
  provenance: RecordProvenance
  updatedAt: string
}

export type InventoryCostMethod = 'moving_weighted_average' | 'fifo_estimate' | 'manual_standard'

export interface ProductLandedCost {
  /** Import / procurement cost (duty, freight, clearance) per unit. */
  importCostMinor?: number
  /** Inbound transportation per unit. */
  inboundTransportMinor?: number
  /** Storage / warehousing allocated per unit. */
  storageCostMinor?: number
  /** Outbound shipping per unit (if not already in deliveryCostMinor). */
  outboundShippingMinor?: number
  /** COD fee per unit. */
  codFeeMinor?: number
  /** Payment-processing fee per unit. */
  paymentProcessingFeeMinor?: number
  /** Promotion / marketing allocated per unit. */
  promotionCostMinor?: number
  /** Damaged-stock loss per unit. */
  damagedStockLossMinor?: number
  /** Any other landed cost per unit. */
  otherLandedCostMinor?: number
}

/** How order-level fees (courier, payment fees) are allocated across SKUs. */
export type OrderFeeAllocationMethod = 'by_quantity' | 'by_revenue' | 'equal' | 'none'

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
  /** Optional matching identifiers and dates used by the reconciliation engine. */
  trackingNumber?: string
  consignmentNumber?: string
  courierPartner?: string
  dispatchDate?: string
  deliveryDate?: string
  returnStatus?: 'none' | 'returned' | 'reversed'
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
  customerId?: string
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
  payerType: 'customer' | 'bank' | 'courier' | 'other' | 'supplier'
  payerReference: string
  paidAt: string
  amountMinor: number
  currency: CurrencyCode
  method: 'bank_credit' | 'cash' | 'courier_settlement' | 'manual'
  sourceKey?: string
  /** Optional party link for Khata ledgers. */
  customerId?: string
  supplierId?: string
  /** Optional note/reason, used for adjustments and reversal traceability. */
  note?: string
  /** Marks a reversing entry (never deletes the original). */
  reversalOf?: string
  provenance: RecordProvenance
}

export interface CustomerLedgerOpening {
  customerId: string
  openingBalanceMinor: number
  dueDate?: string
}

/** Links a payment to an invoice (or supplier bill). Many-to-many, partial allowed, never exceeds available amount. */
export interface PaymentAllocation {
  id: string
  paymentRecordId: string
  targetType: 'invoice' | 'supplier_bill'
  targetId: string
  allocatedMinor: number
  currency: 'PKR'
  createdAt: string
}

export interface Supplier {
  id: string
  name: string
  phone?: string
  email?: string
  openingBalanceMinor: number
  openingDueDate?: string
  provenance: RecordProvenance
  createdAt: string
  updatedAt: string
}

export interface SupplierBill {
  id: string
  supplierId: string
  billNumber: string
  issueDate: string
  dueDate?: string
  amountMinor: number
  currency: 'PKR'
  status: 'unpaid' | 'partly_paid' | 'paid' | 'cancelled'
  note?: string
  provenance: RecordProvenance
  createdAt: string
  updatedAt: string
}

/** A traceable adjustment (credit/debit note) to a party balance; never deletes history. */
export interface LedgerAdjustment {
  id: string
  partyType: 'customer' | 'supplier'
  partyId: string
  kind: 'credit_note' | 'debit_note'
  amountMinor: number
  currency: 'PKR'
  date: string
  reason: string
  targetInvoiceId?: string
  targetBillId?: string
  /** If this row reverses another adjustment, the original adjustment id. */
  reversalOf?: string
  provenance: RecordProvenance
  createdAt: string
}

export type RecurringFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom'
export type RecurringStatus = 'active' | 'paused' | 'cancelled'

/**
 * A recurring obligation template (rent, salaries, utilities, advertising,
 * subscriptions, restocking...). Occurrences are generated into the existing
 * `financialObligations` (used by Cash Flow Radar) exactly once per period,
 * keyed by `recurringSourceId` + `occurrenceKey`.
 */
export interface RecurringObligation {
  id: string
  name: string
  category: 'rent' | 'salaries' | 'utilities' | 'advertising' | 'subscription' | 'restocking' | 'other'
  payee?: string
  amountMinor: number
  currency: 'PKR'
  frequency: RecurringFrequency
  /** For custom frequency, the interval in days. */
  customIntervalDays?: number
  startDate: string
  endDate?: string
  /** Next un-generated due date (or next un-paid occurrence). */
  nextDueDate: string
  status: RecurringStatus
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface CourierSettlementLine {
  id: string
  courierName: string
  orderId?: string
  batchId?: string
  /** Optional matching identifiers and fee/date details captured from courier reports. */
  trackingNumber?: string
  consignmentNumber?: string
  settlementReference?: string
  actualCourierFeeMinor?: number
  actualReturnFeeMinor?: number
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
  /** Optional matching identifiers from bank statements. */
  settlementReference?: string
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
  allocationType: 'combined' | 'partial' | 'manual' | 'demo' | 'auto'
  /** Deterministic matching metadata. Present for engine-created or manually corrected matches. */
  matchRule?: string
  matchStatus?: 'auto_confirmed' | 'needs_review' | 'manual' | 'corrected'
  explanation?: string
  correctedFrom?: { bankTransactionId?: string; courierSettlementLineId?: string; orderId?: string; allocatedMinor: number }
  correctionReason?: string
  correctedAt?: string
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
  /** Optional link to an attached supporting document (receipt / supplier bill / purchase / payment). */
  documentId?: string
  /** What this expense record represents when it carries a supporting document. */
  documentKind?: 'expense' | 'supplier_bill' | 'purchase' | 'payment'
  provenance: RecordProvenance
}

export interface FinancialObligation {
  id: string
  name: string
  amountMinor: number
  currency: 'PKR'
  dueDate: string
  kind: 'supplier' | 'salary' | 'rent' | 'utility' | 'other_receivable' | 'other_payable'
  status: 'planned' | 'received' | 'paid' | 'overdue' | 'skipped'
  certainty: 'actual' | 'expected' | 'planned' | 'estimated' | 'projection'
  sourceKey?: string
  /** Set when this obligation was generated from a recurring template. */
  recurringSourceId?: string
  /** Unique key per generated occurrence (e.g. recurringId:YYYY-MM-DD) to prevent duplicates. */
  occurrenceKey?: string
  category?: string
  payee?: string
  notes?: string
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
  /** Additional fee breakdown (same foreign currency) kept separate from FX effects. */
  platformFeeMinor?: number
  transferFeeMinor?: number
  conversionFeeMinor?: number
  otherFeeMinor?: number
  /** Exchange rate applied by the provider (PKR minor per 1 foreign unit), if recorded. */
  appliedExchangeRateMinorPerUnit?: number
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
  /**
   * For partial payouts: the foreign-currency amount this payout covers.
   * When absent, the payout is treated as covering the full invoice net payout.
   */
  payoutAmountMinor?: number
  /** Set when this payout funds multiple invoices; the allocations hold the split. */
  isPooledPayout?: boolean
  provenance: 'demo' | 'manual' | 'imported'
}

/** Allocates part of a (possibly pooled) FX payout's PKR bank credit to a specific invoice. */
export interface FxPayoutAllocation {
  id: string
  payoutId: string
  exportInvoiceId: string
  /** Foreign-currency amount of the payout attributed to this invoice. */
  foreignAmountMinor: number
  /** PKR bank credit attributed to this invoice. */
  bankCreditMinor: number
  currency: ForeignCurrencyCode
  createdAt: string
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

/** Clear, unambiguous verification states for a source document. */
export type DocumentVerificationStatus = 'verified' | 'needs_review' | 'flagged'

/** The kind of financial record a supporting document is attached to. */
export type DocumentLinkKind = 'expense' | 'supplier_bill' | 'purchase' | 'payment'

/** Fields a user or extraction assistant can fill in for a source document. */
export interface ExtractedDocumentFields {
  vendor?: string
  documentReference?: string
  date?: string
  currency?: string
  subtotal?: number
  tax?: number
  fee?: number
  total?: number
  lineItems?: Array<{ description: string; quantity?: number; unitPrice?: number; lineTotal?: number }>
}

export type DocumentValidationSeverity = 'info' | 'warning' | 'error'

export interface DocumentValidationIssue {
  code: string
  message: string
  severity: DocumentValidationSeverity
}

export type DocumentAuditAction =
  | 'uploaded'
  | 'fields_extracted'
  | 'fields_edited'
  | 'status_changed'
  | 'confirmed'
  | 'linked'
  | 'unlinked'

export interface DocumentAuditEntry {
  id: string
  at: string
  actor: 'system' | 'user'
  action: DocumentAuditAction
  note?: string
  changes?: Record<string, unknown>
  previousStatus?: DocumentVerificationStatus
  newStatus?: DocumentVerificationStatus
}

/**
 * A source document (receipt, supplier bill, purchase invoice, payment
 * confirmation, etc.) stored with its verification status, extracted and
 * confirmed fields, validation issues and audit history. The original file is
 * stored separately as a binary blob and is never overwritten.
 */
export interface SourceDocument {
  id: string
  /** Human label for the document. */
  name: string
  /** What the document supports. */
  kind: DocumentLinkKind
  /** Optional link to the financial record it supports (expense, bill, purchase, payment). */
  linkedExpenseId?: string
  linkedPaymentRecordId?: string
  linkedOrderId?: string
  linkedInvoiceId?: string
  /** File metadata. The binary blob lives in the `documentBlobs` IndexedDB store. */
  fileName: string
  mimeType: string
  fileSizeBytes: number
  /** SHA-256 hex of the original file, used to detect duplicate uploads. */
  fileHash: string
  blobId: string
  status: DocumentVerificationStatus
  /** Values suggested by extraction (never auto-confirmed). */
  extractedFields?: ExtractedDocumentFields
  /** Values the user has confirmed / edited. */
  confirmedFields?: ExtractedDocumentFields
  validationIssues: DocumentValidationIssue[]
  /** Whether a human has explicitly confirmed the document after review. */
  confirmedByUser: boolean
  createdAt: string
  updatedAt: string
  provenance: RecordProvenance
  audit: DocumentAuditEntry[]
}

/** Binary file stored alongside its SourceDocument in IndexedDB. */
export interface DocumentBlob {
  id: string
  documentId: string
  mimeType: string
  fileName: string
  data: ArrayBuffer
  createdAt: string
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

export interface CourierPartner {
  id: string
  name: string
  currency: 'PKR'
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface CourierRateCard {
  id: string
  courierPartnerId?: string
  courierName: string
  /** Rate card is valid from this date; changing a rate card never rewrites earlier orders. */
  effectiveDate: string
  currency: 'PKR'
  /** Flat shipping charge per order (minor units). */
  flatShippingMinor: number
  /** Weight-based charge: base amount plus per-kg rate beyond included weight. */
  weightBaseKg?: number
  weightChargePerKgMinor?: number
  /** Zone-based charges keyed by zone name (minor units). */
  zoneRatesMinor?: Record<string, number>
  /** COD fees: flat and/or percentage of COD collected. */
  codFlatFeeMinor?: number
  codPercentBasisPoints?: number
  /** Return charges. */
  returnFlatFeeMinor?: number
  /** Surcharges. */
  fuelSurchargeMinor?: number
  remoteAreaSurchargeMinor?: number
  additionalServiceFeeMinor?: number
  taxPercentBasisPoints?: number
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface MatchAuditEntry {
  id: string
  createdAt: string
  actor: 'system' | 'user'
  action: 'auto_match' | 'manual_match' | 'correct' | 'remove' | 'review_flag'
  allocationId?: string
  bankTransactionId?: string
  courierSettlementLineId?: string
  orderId?: string
  rule?: string
  previousValue?: Record<string, unknown>
  newValue?: Record<string, unknown>
  reason?: string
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
  fxPayoutAllocations: FxPayoutAllocation[]
  prcRecords: PRCRecord[]
  evidenceDocuments: EvidenceDocument[]
  importBatches: ImportBatch[]
  reconciliationIssues: ReconciliationIssue[]
  courierPartners: CourierPartner[]
  courierRateCards: CourierRateCard[]
  matchAuditLog: MatchAuditEntry[]
  sourceDocuments: SourceDocument[]
  documentBlobs: DocumentBlob[]
  suppliers: Supplier[]
  supplierBills: SupplierBill[]
  paymentAllocations: PaymentAllocation[]
  ledgerAdjustments: LedgerAdjustment[]
  recurringObligations: RecurringObligation[]
  profitabilityPlans: ProfitabilityPlan[]
  cashFlowScenarios: CashFlowScenario[]
}
