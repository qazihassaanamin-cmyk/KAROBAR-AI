import { getAllBusinessData, replaceAllBusinessData } from "./database";
import type {
  Customer,
  FinancialObligation,
  LedgerAdjustment,
  PaymentAllocation,
  PaymentRecord,
  RecurringObligation,
  SharedBusinessData,
  Supplier,
  SupplierBill,
} from "../types/data";
import { allocatedFromPayment, supplierBillOutstanding } from "../domain/khata";
import { generateAllOccurrences } from "../domain/recurring";

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

async function mutate(
  mutator: (data: SharedBusinessData) => void,
): Promise<SharedBusinessData> {
  const data = await getAllBusinessData();
  mutator(data);
  await replaceAllBusinessData(data);
  return data;
}

function isValidDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`))
  );
}

// --- Customer opening balance ------------------------------------------------

export async function setCustomerOpeningBalance(
  customerId: string,
  openingBalanceMinor: number,
  openingDueDate?: string,
): Promise<void> {
  await mutate((data) => {
    const customer = data.customers.find((item) => item.id === customerId);
    if (!customer) throw new Error("Customer not found.");
    if (!Number.isInteger(openingBalanceMinor) || openingBalanceMinor < 0)
      throw new Error(
        "Opening balance must be a non-negative PKR minor-unit amount.",
      );
    if (openingDueDate && !isValidDate(openingDueDate))
      throw new Error("Opening due date must be a valid date.");
    customer.openingBalanceMinor = openingBalanceMinor;
    customer.openingDueDate = openingDueDate;
    customer.updatedAt = now();
  });
}

// --- Suppliers ---------------------------------------------------------------

export async function saveSupplier(input: {
  id?: string;
  name: string;
  phone?: string;
  email?: string;
  openingBalanceMinor?: number;
  openingDueDate?: string;
}): Promise<Supplier> {
  let saved: Supplier;
  await mutate((data) => {
    const name = input.name.trim();
    if (!name) throw new Error("Supplier name is required.");
    if (
      input.openingBalanceMinor !== undefined &&
      (!Number.isInteger(input.openingBalanceMinor) ||
        input.openingBalanceMinor < 0)
    )
      throw new Error("Opening payable must be a non-negative amount.");
    if (input.openingDueDate && !isValidDate(input.openingDueDate))
      throw new Error("Opening due date must be a valid date.");
    const existing = input.id
      ? data.suppliers.find((supplier) => supplier.id === input.id)
      : undefined;
    if (
      data.suppliers.some(
        (supplier) =>
          supplier.id !== existing?.id &&
          supplier.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw new Error("A supplier with that name already exists.");
    if (existing) {
      existing.name = name;
      existing.phone = input.phone?.trim() || undefined;
      existing.email = input.email?.trim() || undefined;
      if (input.openingBalanceMinor !== undefined)
        existing.openingBalanceMinor = input.openingBalanceMinor;
      existing.openingDueDate = input.openingDueDate;
      existing.updatedAt = now();
      saved = existing;
    } else {
      saved = {
        id: createId("supplier"),
        name,
        phone: input.phone?.trim() || undefined,
        email: input.email?.trim() || undefined,
        openingBalanceMinor: input.openingBalanceMinor ?? 0,
        openingDueDate: input.openingDueDate,
        provenance: "manual",
        createdAt: now(),
        updatedAt: now(),
      };
      data.suppliers.push(saved);
    }
  });
  return saved!;
}

export async function saveSupplierBill(input: {
  id?: string;
  supplierId: string;
  billNumber: string;
  issueDate: string;
  dueDate?: string;
  amountMinor: number;
  note?: string;
  purchaseOrderId?: string;
  goodsReceiptId?: string;
}): Promise<SupplierBill> {
  let saved: SupplierBill;
  await mutate((data) => {
    if (!data.suppliers.some((supplier) => supplier.id === input.supplierId))
      throw new Error("Supplier not found.");
    if (!input.billNumber.trim()) throw new Error("Bill number is required.");
    if (!isValidDate(input.issueDate))
      throw new Error("Bill issue date must be valid.");
    if (input.dueDate && !isValidDate(input.dueDate))
      throw new Error("Bill due date must be valid.");
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0)
      throw new Error("Bill amount must be a positive amount.");
    const purchaseOrder = input.purchaseOrderId
      ? data.purchaseOrders?.find((po) => po.id === input.purchaseOrderId)
      : undefined;
    if (input.purchaseOrderId && purchaseOrder?.supplierId !== input.supplierId)
      throw new Error("Linked purchase order must belong to this supplier.");
    const goodsReceipt = input.goodsReceiptId
      ? data.goodsReceipts?.find((receipt) => receipt.id === input.goodsReceiptId)
      : undefined;
    if (input.goodsReceiptId && goodsReceipt?.supplierId !== input.supplierId)
      throw new Error("Linked goods receipt must belong to this supplier.");
    if (
      goodsReceipt?.purchaseOrderId &&
      input.purchaseOrderId &&
      goodsReceipt.purchaseOrderId !== input.purchaseOrderId
    ) {
      throw new Error("Linked purchase order does not match the goods receipt.");
    }
    const existing = input.id
      ? data.supplierBills.find((bill) => bill.id === input.id)
      : undefined;
    if (
      data.supplierBills.some(
        (bill) =>
          bill.id !== existing?.id &&
          bill.supplierId === input.supplierId &&
          bill.billNumber.toLowerCase() ===
            input.billNumber.trim().toLowerCase(),
      )
    )
      throw new Error(
        "That bill number is already recorded for this supplier.",
      );
    if (
      input.goodsReceiptId &&
      data.supplierBills.some(
        (bill) => bill.id !== existing?.id && bill.goodsReceiptId === input.goodsReceiptId,
      )
    ) {
      throw new Error("A supplier bill is already linked to this goods receipt.")
    }
    if (existing) {
      existing.billNumber = input.billNumber.trim();
      existing.issueDate = input.issueDate;
      existing.dueDate = input.dueDate;
      existing.amountMinor = input.amountMinor;
      existing.note = input.note?.trim() || undefined;
      existing.purchaseOrderId = input.purchaseOrderId;
      existing.goodsReceiptId = input.goodsReceiptId;
      existing.updatedAt = now();
      saved = existing;
    } else {
      saved = {
        id: createId("supplier-bill"),
        supplierId: input.supplierId,
        billNumber: input.billNumber.trim(),
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        amountMinor: input.amountMinor,
        currency: "PKR",
        status: "unpaid",
        purchaseOrderId: input.purchaseOrderId,
        goodsReceiptId: input.goodsReceiptId,
        note: input.note?.trim() || undefined,
        provenance: "manual",
        createdAt: now(),
        updatedAt: now(),
      };
      data.supplierBills.push(saved);
    }
  });
  return saved!;
}

// --- Payments and allocations ------------------------------------------------

function assertPaymentNotDuplicated(
  data: SharedBusinessData,
  payment: Omit<PaymentRecord, "id" | "provenance">,
): void {
  const duplicate = data.paymentRecords.some(
    (existing) =>
      existing.payerReference === payment.payerReference &&
      existing.amountMinor === payment.amountMinor &&
      existing.paidAt === payment.paidAt &&
      (existing.customerId ?? "") === (payment.customerId ?? "") &&
      (existing.supplierId ?? "") === (payment.supplierId ?? ""),
  );
  if (duplicate)
    throw new Error(
      "An identical payment has already been recorded (possible duplicate posting).",
    );
}

export async function recordCustomerPayment(input: {
  customerId: string;
  amountMinor: number;
  paidAt?: string;
  reference?: string;
  note?: string;
}): Promise<PaymentRecord> {
  let created: PaymentRecord;
  await mutate((data) => {
    const customer = data.customers.find(
      (item) => item.id === input.customerId,
    );
    if (!customer) throw new Error("Customer not found.");
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0)
      throw new Error("Payment amount must be greater than zero.");
    const payment: Omit<PaymentRecord, "id" | "provenance"> = {
      payerType: "customer",
      payerReference: input.reference?.trim() || customer.displayName,
      paidAt: input.paidAt || today(),
      amountMinor: input.amountMinor,
      currency: "PKR",
      method: "manual",
      customerId: customer.id,
      note: input.note?.trim() || undefined,
    };
    assertPaymentNotDuplicated(data, payment);
    created = {
      ...payment,
      id: createId("customer-payment"),
      provenance: "manual",
    };
    data.paymentRecords.push(created);
  });
  return created!;
}

export async function recordSupplierPayment(input: {
  supplierId: string;
  amountMinor: number;
  paidAt?: string;
  reference?: string;
  note?: string;
}): Promise<PaymentRecord> {
  let created: PaymentRecord;
  await mutate((data) => {
    const supplier = data.suppliers.find(
      (item) => item.id === input.supplierId,
    );
    if (!supplier) throw new Error("Supplier not found.");
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0)
      throw new Error("Payment amount must be greater than zero.");
    const payment: Omit<PaymentRecord, "id" | "provenance"> = {
      payerType: "supplier",
      payerReference: input.reference?.trim() || supplier.name,
      paidAt: input.paidAt || today(),
      amountMinor: input.amountMinor,
      currency: "PKR",
      method: "manual",
      supplierId: supplier.id,
      note: input.note?.trim() || undefined,
    };
    assertPaymentNotDuplicated(data, payment);
    created = {
      ...payment,
      id: createId("supplier-payment"),
      provenance: "manual",
    };
    data.paymentRecords.push(created);
  });
  return created!;
}

export async function recordSupplierBillPayment(input: {
  supplierId: string;
  supplierBillId: string;
  amountMinor: number;
  paidAt?: string;
  reference?: string;
  note?: string;
}): Promise<{ payment: PaymentRecord; allocation: PaymentAllocation }> {
  let result: { payment: PaymentRecord; allocation: PaymentAllocation };
  await mutate((data) => {
    const supplier = data.suppliers.find((item) => item.id === input.supplierId);
    const bill = data.supplierBills.find((item) => item.id === input.supplierBillId);
    if (!supplier || !bill || bill.supplierId !== supplier.id) throw new Error("Supplier bill was not found for this supplier.");
    if (bill.currency !== "PKR") throw new Error("Supplier bill payments currently support PKR only.");
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) throw new Error("Payment amount must be greater than zero.");
    const paidAt = input.paidAt || today();
    if (!isValidDate(paidAt)) throw new Error("Payment date must be valid.");
    const outstanding = targetOutstanding(data, "supplier_bill", bill.id);
    if (input.amountMinor > outstanding) throw new Error("Payment exceeds the remaining supplier bill balance.");
    const payment: Omit<PaymentRecord, "id" | "provenance"> = {
      payerType: "supplier",
      payerReference: input.reference?.trim() || supplier.name,
      paidAt,
      amountMinor: input.amountMinor,
      currency: bill.currency,
      method: "manual",
      supplierId: supplier.id,
      note: input.note?.trim() || undefined,
    };
    assertPaymentNotDuplicated(data, payment);
    const createdPayment: PaymentRecord = {
      ...payment,
      id: createId("supplier-payment"),
      provenance: "manual",
    };
    const allocation: PaymentAllocation = {
      id: createId("payment-allocation"),
      paymentRecordId: createdPayment.id,
      targetType: "supplier_bill",
      targetId: bill.id,
      allocatedMinor: input.amountMinor,
      currency: "PKR",
      createdAt: now(),
    };
    data.paymentRecords.push(createdPayment);
    data.paymentAllocations.push(allocation);
    bill.status = targetOutstanding(data, "supplier_bill", bill.id) <= 0 ? "paid" : "partly_paid";
    bill.updatedAt = now();
    result = { payment: createdPayment, allocation };
  });
  return result!;
}

function targetOutstanding(
  data: SharedBusinessData,
  targetType: PaymentAllocation["targetType"],
  targetId: string,
): number {
  if (targetType === "invoice") {
    const invoice = data.invoices.find((item) => item.id === targetId);
    if (!invoice) throw new Error("Invoice not found.");
    return Math.max(0, invoice.totalMinor - invoice.paidMinor);
  }
  const bill = data.supplierBills.find((item) => item.id === targetId);
  if (!bill) throw new Error("Supplier bill not found.");
  return supplierBillOutstanding(bill, data.paymentAllocations, data.ledgerAdjustments);
}

/**
 * Allocates part or all of a recorded payment to an invoice or supplier bill.
 * Prevents over-allocation on both the payment and the target, and duplicate
 * (payment, target) allocations that would double count.
 */
export async function allocatePayment(
  paymentRecordId: string,
  targetType: PaymentAllocation["targetType"],
  targetId: string,
  allocatedMinor: number,
): Promise<PaymentAllocation> {
  let created: PaymentAllocation;
  await mutate((data) => {
    const payment = data.paymentRecords.find(
      (item) => item.id === paymentRecordId,
    );
    if (!payment) throw new Error("Payment not found.");
    if (!Number.isInteger(allocatedMinor) || allocatedMinor <= 0)
      throw new Error("Allocation must be a positive amount.");
    const remainingPayment = Math.max(
      0,
      payment.amountMinor -
        allocatedFromPayment(payment.id, data.paymentAllocations),
    );
    if (allocatedMinor > remainingPayment)
      throw new Error("Allocation would exceed the available payment amount.");
    const outstanding = targetOutstanding(data, targetType, targetId);
    if (allocatedMinor > outstanding)
      throw new Error(
        "Allocation would exceed the outstanding balance of the target.",
      );

    if (targetType === "invoice") {
      const invoice = data.invoices.find((item) => item.id === targetId)!;
      if (payment.payerType !== 'customer' || !invoice.customerId || payment.customerId !== invoice.customerId)
        throw new Error('Payment customer must match the invoice customer before allocation.');
      if (payment.currency !== invoice.currency)
        throw new Error("Allocation cannot cross currencies.");
      invoice.paidMinor += allocatedMinor;
      invoice.status =
        invoice.paidMinor >= invoice.totalMinor ? "paid" : "partly_paid";
    } else {
      const bill = data.supplierBills.find((item) => item.id === targetId)!;
      if (payment.payerType !== 'supplier' || payment.supplierId !== bill.supplierId)
        throw new Error('Payment supplier must match the supplier bill before allocation.');
      if (payment.currency !== bill.currency)
        throw new Error("Allocation cannot cross currencies.");
      const allocatedTotal =
        data.paymentAllocations
          .filter(
            (allocation) =>
              allocation.targetType === "supplier_bill" &&
              allocation.targetId === bill.id,
          )
          .reduce((sum, allocation) => sum + allocation.allocatedMinor, 0) +
        allocatedMinor;
      bill.status = allocatedTotal >= bill.amountMinor ? "paid" : "partly_paid";
      bill.updatedAt = now();
    }

    created = {
      id: createId("payment-allocation"),
      paymentRecordId,
      targetType,
      targetId,
      allocatedMinor,
      currency: payment.currency,
      createdAt: now(),
    };
    data.paymentAllocations.push(created);
  });
  return created!;
}

export async function removePaymentAllocation(
  allocationId: string,
): Promise<void> {
  await mutate((data) => {
    const allocation = data.paymentAllocations.find(
      (item) => item.id === allocationId,
    );
    if (!allocation) throw new Error("Allocation not found.");
    if (allocation.targetType === "invoice") {
      const invoice = data.invoices.find(
        (item) => item.id === allocation.targetId,
      );
      if (invoice) {
        invoice.paidMinor = Math.max(
          0,
          invoice.paidMinor - allocation.allocatedMinor,
        );
        invoice.status =
          invoice.paidMinor <= 0
            ? "unpaid"
            : invoice.paidMinor >= invoice.totalMinor
              ? "paid"
              : "partly_paid";
      }
    } else {
      const bill = data.supplierBills.find(
        (item) => item.id === allocation.targetId,
      );
      if (bill) {
        const allocatedTotal = data.paymentAllocations
          .filter(
            (item) =>
              item.id !== allocation.id &&
              item.targetType === "supplier_bill" &&
              item.targetId === bill.id,
          )
          .reduce((sum, item) => sum + item.allocatedMinor, 0);
        bill.status =
          allocatedTotal <= 0
            ? "unpaid"
            : allocatedTotal >= bill.amountMinor
              ? "paid"
              : "partly_paid";
        bill.updatedAt = now();
      }
    }
    data.paymentAllocations = data.paymentAllocations.filter(
      (item) => item.id !== allocationId,
    );
  });
}

// --- Ledger adjustments (traceable, non-destructive) ------------------------

export async function addLedgerAdjustment(
  input: Omit<LedgerAdjustment, "id" | "createdAt" | "provenance">,
): Promise<LedgerAdjustment> {
  let created: LedgerAdjustment;
  await mutate((data) => {
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0)
      throw new Error("Adjustment amount must be positive.");
    if (!input.reason.trim())
      throw new Error("A reason is required for a ledger adjustment.");
    if (
      input.partyType === "customer" &&
      !data.customers.some((customer) => customer.id === input.partyId)
    )
      throw new Error("Customer not found.");
    if (
      input.partyType === "supplier" &&
      !data.suppliers.some((supplier) => supplier.id === input.partyId)
    )
      throw new Error("Supplier not found.");
    created = {
      ...input,
      id: createId("ledger-adjustment"),
      createdAt: now(),
      provenance: "manual",
    };
    data.ledgerAdjustments.push(created);
  });
  return created!;
}

/** Reversal is an explicit opposite entry, never a silent delete. */
export async function reverseLedgerAdjustment(
  adjustmentId: string,
  reason: string,
): Promise<LedgerAdjustment> {
  if (!reason.trim())
    throw new Error("A reason is required to reverse an adjustment.");
  let created: LedgerAdjustment;
  await mutate((data) => {
    const original = data.ledgerAdjustments.find(
      (item) => item.id === adjustmentId,
    );
    if (!original) throw new Error("Adjustment not found.");
    if (data.ledgerAdjustments.some((item) => item.reversalOf === adjustmentId))
      throw new Error("This adjustment has already been reversed.");
    created = {
      ...original,
      id: createId("ledger-adjustment"),
      kind: original.kind === "credit_note" ? "debit_note" : "credit_note",
      reason: `Reversal of ${adjustmentId}: ${reason.trim()}`,
      reversalOf: adjustmentId,
      createdAt: now(),
    };
    data.ledgerAdjustments.push(created);
  });
  return created!;
}

// --- Recurring obligations ---------------------------------------------------

export async function saveRecurringObligation(
  input: Omit<RecurringObligation, "id" | "createdAt" | "updatedAt"> & {
    id?: string;
  },
): Promise<RecurringObligation> {
  let saved: RecurringObligation;
  await mutate((data) => {
    if (!input.name.trim())
      throw new Error("Recurring obligation name is required.");
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0)
      throw new Error("Recurring amount must be positive.");
    if (!isValidDate(input.startDate) || !isValidDate(input.nextDueDate))
      throw new Error("Start and next due dates must be valid.");
    if (input.endDate && !isValidDate(input.endDate))
      throw new Error("End date must be valid.");
    if (input.endDate && input.endDate < input.startDate)
      throw new Error("End date cannot be before the start date.");
    if (
      input.frequency === "custom" &&
      (!input.customIntervalDays || input.customIntervalDays <= 0)
    )
      throw new Error("Custom frequency requires a positive interval in days.");
    const existing = input.id
      ? data.recurringObligations.find((item) => item.id === input.id)
      : undefined;
    if (existing) {
      Object.assign(existing, {
        ...input,
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: now(),
      });
      saved = existing;
    } else {
      saved = {
        ...input,
        id: createId("recurring"),
        createdAt: now(),
        updatedAt: now(),
      };
      data.recurringObligations.push(saved);
    }
  });
  return saved!;
}

/**
 * Generates missing occurrences for all active recurring templates up to the
 * given date, writing them into `financialObligations` exactly once.
 */
export async function generateRecurringOccurrences(
  upToDate?: string,
): Promise<{ created: number }> {
  let createdCount = 0;
  await mutate((data) => {
    const target =
      upToDate || data.businessProfiles[0]?.snapshotDate || today();
    const { created, updatedRecurring } = generateAllOccurrences(data, target);
    if (created.length) data.financialObligations.push(...created);
    for (const updated of updatedRecurring) {
      const existing = data.recurringObligations.find(
        (item) => item.id === updated.id,
      );
      if (existing) {
        existing.nextDueDate = updated.nextDueDate;
        existing.updatedAt = now();
      }
    }
    createdCount = created.length;
  });
  return { created: createdCount };
}

/** Marks a generated occurrence (a FinancialObligation with recurringSourceId) as paid. */
export async function markOccurrencePaid(
  obligationId: string,
  paidDate?: string,
): Promise<void> {
  await mutate((data) => {
    const obligation = data.financialObligations.find(
      (item) => item.id === obligationId,
    );
    if (!obligation) throw new Error("Obligation not found.");
    if (!obligation.recurringSourceId)
      throw new Error("Only a recurring occurrence can be marked here.");
    obligation.status = "paid";
    obligation.certainty = "actual";
    obligation.notes = `${obligation.notes ? `${obligation.notes} ` : ""}Paid${paidDate ? ` on ${paidDate}` : ""}.`;
  });
}

/** Skips or cancels a single occurrence without deleting its history. */
export async function skipOccurrence(
  obligationId: string,
  note?: string,
): Promise<void> {
  await mutate((data) => {
    const obligation = data.financialObligations.find(
      (item) => item.id === obligationId,
    );
    if (!obligation) throw new Error("Obligation not found.");
    if (!obligation.recurringSourceId)
      throw new Error("Only a recurring occurrence can be skipped.");
    obligation.status = "skipped";
    obligation.notes = `${obligation.notes ? `${obligation.notes} ` : ""}Skipped${note ? `: ${note}` : ""}.`;
  });
}

export async function setRecurringStatus(
  recurringId: string,
  status: RecurringObligation["status"],
): Promise<void> {
  await mutate((data) => {
    const recurring = data.recurringObligations.find(
      (item) => item.id === recurringId,
    );
    if (!recurring) throw new Error("Recurring obligation not found.");
    recurring.status = status;
    recurring.updatedAt = now();
  });
}

// --- Minimum cash buffer -----------------------------------------------------

export async function setMinCashBuffer(bufferMinor: number): Promise<void> {
  await mutate((data) => {
    const business = data.businessProfiles[0];
    if (!business)
      throw new Error(
        "Create a business profile before setting a cash buffer.",
      );
    if (!Number.isInteger(bufferMinor) || bufferMinor < 0)
      throw new Error("Minimum cash buffer must be a non-negative amount.");
    business.minCashBufferMinor = bufferMinor;
    business.updatedAt = now();
  });
}

export type { Customer, FinancialObligation };
