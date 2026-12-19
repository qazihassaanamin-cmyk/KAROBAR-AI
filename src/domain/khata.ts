import type {
  Customer,
  Invoice,
  LedgerAdjustment,
  PaymentAllocation,
  PaymentRecord,
  SharedBusinessData,
  Supplier,
  SupplierBill,
} from "../types/data";

/**
 * Customer and supplier Khata sub-ledger + aging calculations.
 *
 * These are derived views built from the existing invoices, bills, payments
 * and allocation records. Nothing here duplicates a financial record; every
 * balance traces back to the underlying documents / payments.
 */

export type AgingBucket = "not_due" | "0_7" | "8_15" | "16_30" | "30_plus";

export const AGING_BUCKETS: AgingBucket[] = [
  "not_due",
  "0_7",
  "8_15",
  "16_30",
  "30_plus",
];

export const AGING_LABELS: Record<AgingBucket, string> = {
  not_due: "Not yet due",
  "0_7": "0–7 days",
  "8_15": "8–15 days",
  "16_30": "16–30 days",
  "30_plus": "30+ days",
};

function daysBetween(dateA: string, dateB: string): number {
  const a = Date.parse(`${dateA}T00:00:00Z`);
  const b = Date.parse(`${dateB}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((a - b) / 86_400_000);
}

/** Days overdue relative to an "as of" date. Negative = not yet due. */
export function overdueDays(
  dueDate: string | undefined,
  asOfDate: string,
): number {
  if (!dueDate) return 0;
  return daysBetween(asOfDate, dueDate);
}

export function agingBucket(
  dueDate: string | undefined,
  asOfDate: string,
): AgingBucket {
  if (!dueDate) return "not_due";
  const days = overdueDays(dueDate, asOfDate);
  if (days <= 0) return "not_due";
  if (days <= 7) return "0_7";
  if (days <= 15) return "8_15";
  if (days <= 30) return "16_30";
  return "30_plus";
}

export interface CustomerLedgerEntry {
  id: string;
  date: string;
  type: "opening" | "invoice" | "payment" | "credit_note" | "debit_note";
  description: string;
  /** Positive increases what the customer owes; negative reduces it. */
  amountMinor: number;
  runningBalanceMinor: number;
  dueDate?: string;
  relatedId?: string;
  status?: AgingBucket;
}

export interface CustomerLedgerSummary {
  customer: Customer;
  openingBalanceMinor: number;
  invoicedMinor: number;
  paidMinor: number;
  adjustmentsMinor: number;
  outstandingMinor: number;
  overdueMinor: number;
  entries: CustomerLedgerEntry[];
}

export interface InvoiceBalance {
  invoice: Invoice;
  outstandingMinor: number;
  overdueDays: number;
  bucket: AgingBucket;
  isOverdue: boolean;
}

export interface PartyAgingRow {
  targetId: string;
  partyId: string;
  currency: string;
  label: string;
  dueDate?: string;
  outstandingMinor: number;
  overdueDays: number;
  bucket: AgingBucket;
}

export interface AgingReport {
  buckets: Record<
    AgingBucket,
    { count: number; amountMinor: number; amountByCurrency: Record<string, number>; rows: PartyAgingRow[] }
  >;
  totalOutstandingMinor: number;
  totalsByCurrency: Record<string, number>;
}

/** Amount of a payment consumed by allocations. */
export function allocatedFromPayment(
  paymentId: string,
  allocations: PaymentAllocation[],
): number {
  return allocations
    .filter((allocation) => allocation.paymentRecordId === paymentId)
    .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0);
}

export function paymentRemaining(
  payment: PaymentRecord,
  allocations: PaymentAllocation[],
): number {
  return Math.max(
    0,
    payment.amountMinor - allocatedFromPayment(payment.id, allocations),
  );
}

/** Outstanding on an invoice = total − (paid amount recorded on the invoice). */
export function invoiceOutstanding(invoice: Invoice): number {
  if (["draft", "cancelled"].includes(invoice.status)) return 0;
  return Math.max(0, invoice.totalMinor - invoice.paidMinor);
}

export function supplierBillOutstanding(
  bill: SupplierBill,
  allocations: PaymentAllocation[],
  adjustments: LedgerAdjustment[] = [],
): number {
  if (bill.status === "cancelled") return 0;
  const allocated = allocations
    .filter(
      (allocation) =>
        allocation.targetType === "supplier_bill" &&
        allocation.targetId === bill.id,
    )
    .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0);
  const billAdjustments = adjustments
    .filter((adjustment) => adjustment.partyType === "supplier" && adjustment.targetBillId === bill.id)
    .reduce(
      (sum, adjustment) => sum + (adjustment.kind === "credit_note" ? adjustment.amountMinor : -adjustment.amountMinor),
      0,
    );
  return Math.max(0, bill.amountMinor - allocated - billAdjustments);
}

export function invoiceBalance(
  invoice: Invoice,
  asOfDate: string,
): InvoiceBalance {
  const outstanding = invoiceOutstanding(invoice);
  const days = overdueDays(invoice.dueDate, asOfDate);
  return {
    invoice,
    outstandingMinor: outstanding,
    overdueDays: days > 0 ? days : 0,
    bucket: agingBucket(invoice.dueDate, asOfDate),
    isOverdue: outstanding > 0 && days > 0,
  };
}

/** Builds one customer's Khata ledger with a running balance, sorted by date. */
export function buildCustomerLedger(
  data: SharedBusinessData,
  customerId: string,
  asOfDate?: string,
): CustomerLedgerSummary | null {
  const customer = data.customers.find((item) => item.id === customerId);
  if (!customer) return null;
  const asOf =
    asOfDate ??
    data.businessProfiles[0]?.snapshotDate ??
    new Date().toISOString().slice(0, 10);
  const raw: Array<Omit<CustomerLedgerEntry, "runningBalanceMinor">> = [];

  if (customer.openingBalanceMinor && customer.openingBalanceMinor !== 0) {
    raw.push({
      id: `opening-${customer.id}`,
      date: customer.createdAt?.slice(0, 10) ?? asOf,
      type: "opening",
      description: "Opening balance",
      amountMinor: customer.openingBalanceMinor,
      dueDate: customer.openingDueDate,
      relatedId: customer.id,
    });
  }

  for (const invoice of data.invoices) {
    if (invoice.customerId !== customerId) continue;
    if (["draft", "cancelled"].includes(invoice.status)) continue;
    raw.push({
      id: invoice.id,
      date: invoice.issueDate,
      type: "invoice",
      description: `Invoice ${invoice.invoiceNumber}`,
      amountMinor: invoice.totalMinor,
      dueDate: invoice.dueDate,
      relatedId: invoice.id,
    });
  }

  // Payments: those linked to this customer directly or via an invoice of this customer.
  const customerInvoiceIds = new Set(
    data.invoices
      .filter((invoice) => invoice.customerId === customerId)
      .map((invoice) => invoice.id),
  );
  for (const payment of data.paymentRecords) {
    if (payment.currency !== "PKR") continue;
    const linkedViaInvoice = payment.sourceKey
      ? customerInvoiceIds.has(payment.sourceKey)
      : false;
    if (payment.customerId !== customerId && !linkedViaInvoice) continue;
    raw.push({
      id: payment.id,
      date: payment.paidAt,
      type: "payment",
      description: `Payment ${payment.payerReference}`,
      amountMinor: -payment.amountMinor,
      relatedId: payment.id,
    });
  }

  for (const adjustment of data.ledgerAdjustments) {
    if (
      adjustment.partyType !== "customer" ||
      adjustment.partyId !== customerId
    )
      continue;
    raw.push({
      id: adjustment.id,
      date: adjustment.date,
      type: adjustment.kind === "credit_note" ? "credit_note" : "debit_note",
      description: `${adjustment.kind === "credit_note" ? "Credit note" : "Debit note"}: ${adjustment.reason}`,
      amountMinor:
        adjustment.kind === "credit_note"
          ? -adjustment.amountMinor
          : adjustment.amountMinor,
      relatedId: adjustment.targetInvoiceId ?? adjustment.id,
    });
  }

  raw.sort(
    (left, right) =>
      left.date.localeCompare(right.date) ||
      left.type.localeCompare(right.type),
  );
  let running = 0;
  const entries: CustomerLedgerEntry[] = raw.map((entry) => {
    running += entry.amountMinor;
    return {
      ...entry,
      runningBalanceMinor: running,
      status: entry.dueDate ? agingBucket(entry.dueDate, asOf) : undefined,
    };
  });

  const invoicedMinor = raw
    .filter((entry) => entry.type === "invoice")
    .reduce((sum, entry) => sum + entry.amountMinor, 0);
  const paidMinor = raw
    .filter((entry) => entry.type === "payment")
    .reduce((sum, entry) => sum - entry.amountMinor, 0);
  const adjustmentsMinor = raw
    .filter(
      (entry) => entry.type === "credit_note" || entry.type === "debit_note",
    )
    .reduce((sum, entry) => sum + entry.amountMinor, 0);
  const openingBalanceMinor = customer.openingBalanceMinor ?? 0;
  const outstandingMinor = Math.max(0, running);
  const overdueMinor = entries
    .filter(
      (entry) =>
        entry.type === "invoice" &&
        entry.dueDate &&
        overdueDays(entry.dueDate, asOf) > 0,
    )
    .reduce(
      (sum, entry) => sum + invoiceOutstanding(data.invoices.find((invoice) => invoice.id === entry.relatedId)!),
      0,
    );

  return {
    customer,
    openingBalanceMinor,
    invoicedMinor,
    paidMinor,
    adjustmentsMinor,
    outstandingMinor,
    overdueMinor,
    entries,
  };
}

export interface SupplierLedgerEntry {
  id: string;
  date: string;
  type: "opening" | "bill" | "payment" | "credit_note" | "debit_note";
  description: string;
  /** Positive increases what the business owes the supplier; negative reduces it. */
  amountMinor: number;
  runningBalanceMinor: number;
  dueDate?: string;
  relatedId?: string;
  status?: AgingBucket;
}

export interface SupplierLedgerSummary {
  supplier: Supplier;
  openingPayableMinor: number;
  billedMinor: number;
  paidMinor: number;
  adjustmentsMinor: number;
  outstandingMinor: number;
  overdueMinor: number;
  entries: SupplierLedgerEntry[];
}

export function buildSupplierLedger(
  data: SharedBusinessData,
  supplierId: string,
  asOfDate?: string,
): SupplierLedgerSummary | null {
  const supplier = data.suppliers.find((item) => item.id === supplierId);
  if (!supplier) return null;
  const asOf =
    asOfDate ??
    data.businessProfiles[0]?.snapshotDate ??
    new Date().toISOString().slice(0, 10);
  const raw: Array<Omit<SupplierLedgerEntry, "runningBalanceMinor">> = [];

  if (supplier.openingBalanceMinor && supplier.openingBalanceMinor !== 0) {
    raw.push({
      id: `opening-${supplier.id}`,
      date: supplier.createdAt?.slice(0, 10) ?? asOf,
      type: "opening",
      description: "Opening payable",
      amountMinor: supplier.openingBalanceMinor,
      dueDate: supplier.openingDueDate,
      relatedId: supplier.id,
    });
  }

  for (const bill of data.supplierBills) {
    if (bill.supplierId !== supplierId || bill.status === "cancelled") continue;
    raw.push({
      id: bill.id,
      date: bill.issueDate,
      type: "bill",
      description: `Bill ${bill.billNumber}`,
      amountMinor: bill.amountMinor,
      dueDate: bill.dueDate,
      relatedId: bill.id,
    });
  }

  for (const payment of data.paymentRecords) {
    if (payment.supplierId !== supplierId) continue;
    if (payment.payerType !== "supplier" && payment.method !== "manual")
      continue;
    raw.push({
      id: payment.id,
      date: payment.paidAt,
      type: "payment",
      description: `Payment ${payment.payerReference}`,
      amountMinor: -payment.amountMinor,
      relatedId: payment.id,
    });
  }

  for (const adjustment of data.ledgerAdjustments) {
    if (
      adjustment.partyType !== "supplier" ||
      adjustment.partyId !== supplierId
    )
      continue;
    raw.push({
      id: adjustment.id,
      date: adjustment.date,
      type: adjustment.kind === "credit_note" ? "credit_note" : "debit_note",
      description: `${adjustment.kind === "credit_note" ? "Credit note" : "Debit note"}: ${adjustment.reason}`,
      amountMinor:
        adjustment.kind === "credit_note"
          ? -adjustment.amountMinor
          : adjustment.amountMinor,
      relatedId: adjustment.targetBillId ?? adjustment.id,
    });
  }

  raw.sort(
    (left, right) =>
      left.date.localeCompare(right.date) ||
      left.type.localeCompare(right.type),
  );
  let running = 0;
  const entries: SupplierLedgerEntry[] = raw.map((entry) => {
    running += entry.amountMinor;
    return {
      ...entry,
      runningBalanceMinor: running,
      status: entry.dueDate ? agingBucket(entry.dueDate, asOf) : undefined,
    };
  });

  const billedMinor = raw
    .filter((entry) => entry.type === "bill")
    .reduce((sum, entry) => sum + entry.amountMinor, 0);
  const paidMinor = raw
    .filter((entry) => entry.type === "payment")
    .reduce((sum, entry) => sum - entry.amountMinor, 0);
  const adjustmentsMinor = raw
    .filter(
      (entry) => entry.type === "credit_note" || entry.type === "debit_note",
    )
    .reduce((sum, entry) => sum + entry.amountMinor, 0);
  const openingPayableMinor = supplier.openingBalanceMinor ?? 0;

  return {
    supplier,
    openingPayableMinor,
    billedMinor,
    paidMinor,
    adjustmentsMinor,
    outstandingMinor: Math.max(0, running),
    overdueMinor: entries
      .filter(
        (entry) =>
          entry.type === "bill" &&
          entry.dueDate &&
          overdueDays(entry.dueDate, asOf) > 0,
      )
      .reduce(
        (sum, entry) =>
          sum +
          supplierBillOutstanding(
            data.supplierBills.find((bill) => bill.id === entry.relatedId)!,
            data.paymentAllocations,
            data.ledgerAdjustments,
          ),
        0,
      ),
    entries,
  };
}

function emptyBucketMap(): Record<
  AgingBucket,
  { count: number; amountMinor: number; amountByCurrency: Record<string, number>; rows: PartyAgingRow[] }
> {
  return {
    not_due: { count: 0, amountMinor: 0, amountByCurrency: {}, rows: [] },
    "0_7": { count: 0, amountMinor: 0, amountByCurrency: {}, rows: [] },
    "8_15": { count: 0, amountMinor: 0, amountByCurrency: {}, rows: [] },
    "16_30": { count: 0, amountMinor: 0, amountByCurrency: {}, rows: [] },
    "30_plus": { count: 0, amountMinor: 0, amountByCurrency: {}, rows: [] },
  };
}

/** Receivables aging across all customers (invoices + customer opening balances). */
export function buildReceivablesAging(
  data: SharedBusinessData,
  asOfDate?: string,
): AgingReport {
  const asOf =
    asOfDate ??
    data.businessProfiles[0]?.snapshotDate ??
    new Date().toISOString().slice(0, 10);
  const buckets = emptyBucketMap();
  for (const invoice of data.invoices) {
    const outstanding = invoiceOutstanding(invoice);
    if (outstanding <= 0) continue;
    const bucket = agingBucket(invoice.dueDate, asOf);
    const row: PartyAgingRow = {
      targetId: invoice.id,
      partyId: invoice.customerId ?? '',
      currency: invoice.currency,
      label: `Invoice ${invoice.invoiceNumber}`,
      dueDate: invoice.dueDate,
      outstandingMinor: outstanding,
      overdueDays: Math.max(0, overdueDays(invoice.dueDate, asOf)),
      bucket,
    };
    buckets[bucket].rows.push(row);
    buckets[bucket].count += 1;
    buckets[bucket].amountByCurrency[row.currency] = (buckets[bucket].amountByCurrency[row.currency] ?? 0) + outstanding;
    if (row.currency === 'PKR') buckets[bucket].amountMinor += outstanding;
  }
  for (const customer of data.customers) {
    if (!customer.openingBalanceMinor || customer.openingBalanceMinor <= 0)
      continue;
    const bucket = agingBucket(customer.openingDueDate, asOf);
    const row: PartyAgingRow = {
      targetId: `customer-opening-${customer.id}`,
      partyId: customer.id,
      currency: 'PKR',
      label: `${customer.displayName} opening balance`,
      dueDate: customer.openingDueDate,
      outstandingMinor: customer.openingBalanceMinor,
      overdueDays: Math.max(0, overdueDays(customer.openingDueDate, asOf)),
      bucket,
    };
    buckets[bucket].rows.push(row);
    buckets[bucket].count += 1;
    buckets[bucket].amountMinor += customer.openingBalanceMinor;
    buckets[bucket].amountByCurrency.PKR = (buckets[bucket].amountByCurrency.PKR ?? 0) + customer.openingBalanceMinor;
  }
  return {
    buckets,
    totalOutstandingMinor: AGING_BUCKETS.reduce(
      (sum, bucket) => sum + buckets[bucket].amountMinor,
      0,
    ),
    totalsByCurrency: Object.fromEntries([...new Set(Object.values(buckets).flatMap((bucket) => bucket.rows.map((row) => row.currency)))].map((currency) => [
      currency,
      AGING_BUCKETS.reduce((sum, bucket) => sum + (buckets[bucket].amountByCurrency[currency] ?? 0), 0),
    ])),
  };
}

/** Payables aging across all suppliers (bills + supplier opening payables). */
export function buildPayablesAging(
  data: SharedBusinessData,
  asOfDate?: string,
): AgingReport {
  const asOf =
    asOfDate ??
    data.businessProfiles[0]?.snapshotDate ??
    new Date().toISOString().slice(0, 10);
  const buckets = emptyBucketMap();
  for (const bill of data.supplierBills) {
    const outstanding = supplierBillOutstanding(bill, data.paymentAllocations, data.ledgerAdjustments);
    if (outstanding <= 0) continue;
    const bucket = agingBucket(bill.dueDate, asOf);
    const row: PartyAgingRow = {
      targetId: bill.id,
      partyId: bill.supplierId,
      currency: bill.currency,
      label: `Bill ${bill.billNumber}`,
      dueDate: bill.dueDate,
      outstandingMinor: outstanding,
      overdueDays: Math.max(0, overdueDays(bill.dueDate, asOf)),
      bucket,
    };
    buckets[bucket].rows.push(row);
    buckets[bucket].count += 1;
    buckets[bucket].amountByCurrency[row.currency] = (buckets[bucket].amountByCurrency[row.currency] ?? 0) + outstanding;
    if (row.currency === 'PKR') buckets[bucket].amountMinor += outstanding;
  }
  for (const supplier of data.suppliers) {
    if (!supplier.openingBalanceMinor || supplier.openingBalanceMinor <= 0)
      continue;
    const bucket = agingBucket(supplier.openingDueDate, asOf);
    const row: PartyAgingRow = {
      targetId: `supplier-opening-${supplier.id}`,
      partyId: supplier.id,
      currency: 'PKR',
      label: `${supplier.name} opening payable`,
      dueDate: supplier.openingDueDate,
      outstandingMinor: supplier.openingBalanceMinor,
      overdueDays: Math.max(0, overdueDays(supplier.openingDueDate, asOf)),
      bucket,
    };
    buckets[bucket].rows.push(row);
    buckets[bucket].count += 1;
    buckets[bucket].amountMinor += supplier.openingBalanceMinor;
    buckets[bucket].amountByCurrency.PKR = (buckets[bucket].amountByCurrency.PKR ?? 0) + supplier.openingBalanceMinor;
  }
  const totalsByCurrency = Object.fromEntries([...new Set(Object.values(buckets).flatMap((bucket) => bucket.rows.map((row) => row.currency)))].map((currency) => [
    currency,
    AGING_BUCKETS.reduce((sum, bucket) => sum + (buckets[bucket].amountByCurrency[currency] ?? 0), 0),
  ]))
  return {
    buckets,
    totalOutstandingMinor: AGING_BUCKETS.reduce(
      (sum, bucket) => sum + buckets[bucket].amountMinor,
      0,
    ),
    totalsByCurrency,
  };
}

/** Customer-level outstanding total from the ledger (must equal invoices + opening − payments + adjustments). */
export function customerOutstanding(
  data: SharedBusinessData,
  customerId: string,
): number {
  return buildCustomerLedger(data, customerId)?.outstandingMinor ?? 0;
}

export function supplierOutstanding(
  data: SharedBusinessData,
  supplierId: string,
): number {
  return buildSupplierLedger(data, supplierId)?.outstandingMinor ?? 0;
}

export type { LedgerAdjustment };
