import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { createDemoBusinessData } from "../data/demoData";
import {
  getAllBusinessData,
  replaceAllBusinessData,
} from "../services/database";
import {
  agingBucket,
  buildCustomerLedger,
  buildPayablesAging,
  buildReceivablesAging,
  buildSupplierLedger,
  invoiceBalance,
  overdueDays,
  paymentRemaining,
  supplierBillOutstanding,
} from "../domain/khata";
import {
  advanceRecurringDate,
  generateOccurrences,
  obligationKindForCategory,
} from "../domain/recurring";
import {
  buildCashFlowForecast,
  getDefaultScenarioOverrides,
} from "../domain/cashFlow";
import {
  addLedgerAdjustment,
  allocatePayment,
  generateRecurringOccurrences,
  markOccurrencePaid,
  recordCustomerPayment,
  recordSupplierPayment,
  reverseLedgerAdjustment,
  saveRecurringObligation,
  saveSupplier,
  saveSupplierBill,
  setCustomerOpeningBalance,
  setMinCashBuffer,
  skipOccurrence,
} from "../services/khataRepository";
import {
  saveCustomer,
  createInvoiceFromOrder,
  createOrder,
} from "../services/salesRepository";
import type {
  Customer,
  RecurringObligation,
  SharedBusinessData,
} from "../types/data";

const r = (amount: number) => amount * 100;

const emptyData = (): SharedBusinessData => ({
  businessProfiles: [
    {
      id: "biz",
      name: "Biz",
      countryCode: "PK",
      baseCurrency: "PKR",
      businessType: "business",
      snapshotDate: "2026-12-18",
      provenance: "manual",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
  ],
  customers: [],
  products: [],
  productCostHistory: [],
  stockMovements: [],
  orders: [],
  orderItems: [],
  invoices: [],
  invoiceLines: [],
  paymentRecords: [],
  courierSettlementLines: [],
  settlementBatches: [],
  bankTransactions: [],
  bankAllocations: [],
  expenses: [],
  financialObligations: [],
  exportInvoices: [],
  fxPayoutAllocations: [],
  fxPayouts: [],
  prcRecords: [],
  evidenceDocuments: [],
  importBatches: [],
  reconciliationIssues: [],
  courierPartners: [],
  courierRateCards: [],
  matchAuditLog: [],
  sourceDocuments: [],
  documentBlobs: [],
  suppliers: [],
  supplierBills: [],
  paymentAllocations: [],
  ledgerAdjustments: [],
  recurringObligations: [],
  profitabilityPlans: [],
  cashFlowScenarios: [],
});

beforeEach(async () => {
  await replaceAllBusinessData(createDemoBusinessData());
});

describe("aging buckets", () => {
  it("computes overdue days and the five buckets from due date", () => {
    const asOf = "2026-12-31";
    expect(overdueDays("2027-01-05", asOf)).toBe(-5);
    expect(agingBucket("2027-01-05", asOf)).toBe("not_due");
    expect(agingBucket("2026-12-31", asOf)).toBe("not_due");
    expect(agingBucket("2026-12-30", asOf)).toBe("0_7");
    expect(agingBucket("2026-12-24", asOf)).toBe("0_7");
    expect(agingBucket("2026-12-23", asOf)).toBe("8_15");
    expect(agingBucket("2026-12-16", asOf)).toBe("8_15");
    expect(agingBucket("2026-12-15", asOf)).toBe("16_30");
    expect(agingBucket("2026-12-01", asOf)).toBe("16_30");
    expect(agingBucket("2026-11-30", asOf)).toBe("30_plus");
  });

  it("marks an invoice overdue only when unpaid and past due", () => {
    const base = {
      id: "i",
      invoiceNumber: "INV-1",
      issueDate: "2026-12-01",
      dueDate: "2026-12-10",
      status: "unpaid" as const,
      currency: "PKR" as const,
      discountMinor: 0,
      shippingMinor: 0,
      manualTaxMinor: 0,
      totalMinor: r(1000),
      paidMinor: 0,
      provenance: "manual" as const,
    };
    expect(invoiceBalance(base, "2026-12-15")).toMatchObject({
      outstandingMinor: r(1000),
      overdueDays: 5,
      bucket: "0_7",
      isOverdue: true,
    });
    expect(
      invoiceBalance(
        { ...base, paidMinor: r(1000), status: "paid" },
        "2026-12-15",
      ).outstandingMinor,
    ).toBe(0);
    expect(invoiceBalance(base, "2026-12-05")).toMatchObject({
      bucket: "not_due",
      isOverdue: false,
    });
  });
});

describe("customer Khata", () => {
  it("builds a running balance with opening balance, invoice, payment and credit note", async () => {
    const data = emptyData();
    await replaceAllBusinessData(data);
    const customer = await saveCustomer({ displayName: "Customer A" });
    await setCustomerOpeningBalance(customer.id, r(500), "2026-12-01");

    // Create an invoice for this customer via the shared invoice store.
    const before = await getAllBusinessData();
    before.invoices.push({
      id: "inv-1",
      customerId: customer.id,
      orderId: undefined,
      invoiceNumber: "INV-0001",
      issueDate: "2026-12-05",
      dueDate: "2026-12-15",
      status: "unpaid",
      currency: "PKR",
      discountMinor: 0,
      shippingMinor: 0,
      manualTaxMinor: 0,
      totalMinor: r(2000),
      paidMinor: 0,
      provenance: "manual",
    });
    await replaceAllBusinessData(before);

    const payment = await recordCustomerPayment({
      customerId: customer.id,
      amountMinor: r(800),
      paidAt: "2026-12-10",
      reference: "PAY-1",
    });
    await allocatePayment(payment.id, "invoice", "inv-1", r(800));
    await addLedgerAdjustment({
      partyType: "customer",
      partyId: customer.id,
      kind: "credit_note",
      amountMinor: r(100),
      currency: "PKR",
      date: "2026-12-12",
      reason: "Returned item",
    });

    const after = await getAllBusinessData();
    const ledger = buildCustomerLedger(after, customer.id, "2026-12-18")!;
    // opening 500 + invoice 2000 - payment 800 - credit 100 = 1600
    expect(ledger.outstandingMinor).toBe(r(1600));
    expect(ledger.invoicedMinor).toBe(r(2000));
    expect(ledger.paidMinor).toBe(r(800));
    expect(ledger.adjustmentsMinor).toBe(r(-100));
    expect(ledger.overdueMinor).toBe(r(1200));
    const last = ledger.entries[ledger.entries.length - 1];
    expect(last.runningBalanceMinor).toBe(r(1600));
    expect(ledger.entries.some((entry) => entry.type === "credit_note")).toBe(
      true,
    );
    // Invoice was reduced by allocation to partial
    expect(after.invoices.find((inv) => inv.id === "inv-1")?.paidMinor).toBe(
      r(800),
    );
    expect(after.invoices.find((inv) => inv.id === "inv-1")?.status).toBe(
      "partly_paid",
    );
  });

  it("prevents over-allocation and duplicate posting", async () => {
    const customer = await saveCustomer({ displayName: "Customer B" });
    const before = await getAllBusinessData();
    before.invoices.push({
      id: "inv-b",
      customerId: customer.id,
      invoiceNumber: "INV-B",
      issueDate: "2026-12-05",
      dueDate: "2026-12-15",
      status: "unpaid",
      currency: "PKR",
      discountMinor: 0,
      shippingMinor: 0,
      manualTaxMinor: 0,
      totalMinor: r(1000),
      paidMinor: 0,
      provenance: "manual",
    });
    await replaceAllBusinessData(before);
    const payment = await recordCustomerPayment({
      customerId: customer.id,
      amountMinor: r(600),
      paidAt: "2026-12-10",
      reference: "PAY-B",
    });
    // Allocating more than payment
    await expect(
      allocatePayment(payment.id, "invoice", "inv-b", r(700)),
    ).rejects.toThrow(/exceed/);
    // Allocating more than outstanding
    await expect(
      allocatePayment(payment.id, "invoice", "inv-b", r(600)),
    ).resolves.toBeTruthy();
    await expect(
      allocatePayment(payment.id, "invoice", "inv-b", r(1)),
    ).rejects.toThrow(/exceed/);
    // Duplicate payment posting rejected
    await expect(
      recordCustomerPayment({
        customerId: customer.id,
        amountMinor: r(600),
        paidAt: "2026-12-10",
        reference: "PAY-B",
      }),
    ).rejects.toThrow(/duplicate/i);
  });

  it("rejects allocating a customer payment to another customer's invoice", async () => {
    const payer = await saveCustomer({ displayName: "Customer Payer" });
    const owner = await saveCustomer({ displayName: "Invoice Owner" });
    const data = await getAllBusinessData();
    data.invoices.push({ id: "owned-invoice", customerId: owner.id, invoiceNumber: "INV-OWNED", issueDate: "2026-12-01", dueDate: "2026-12-10", status: "unpaid", currency: "PKR", discountMinor: 0, shippingMinor: 0, manualTaxMinor: 0, totalMinor: r(1000), paidMinor: 0, provenance: "manual" });
    await replaceAllBusinessData(data);
    const payment = await recordCustomerPayment({ customerId: payer.id, amountMinor: r(500), reference: "WRONG-PARTY" });
    await expect(allocatePayment(payment.id, "invoice", "owned-invoice", r(100))).rejects.toThrow(/customer must match/i);
  });

  it("allocates one payment to multiple invoices partially", async () => {
    const customer = await saveCustomer({ displayName: "Customer C" });
    const before = await getAllBusinessData();
    before.invoices.push(
      {
        id: "inv-c1",
        customerId: customer.id,
        invoiceNumber: "INV-C1",
        issueDate: "2026-12-01",
        dueDate: "2026-12-10",
        status: "unpaid",
        currency: "PKR",
        discountMinor: 0,
        shippingMinor: 0,
        manualTaxMinor: 0,
        totalMinor: r(1000),
        paidMinor: 0,
        provenance: "manual",
      },
      {
        id: "inv-c2",
        customerId: customer.id,
        invoiceNumber: "INV-C2",
        issueDate: "2026-12-02",
        dueDate: "2026-12-20",
        status: "unpaid",
        currency: "PKR",
        discountMinor: 0,
        shippingMinor: 0,
        manualTaxMinor: 0,
        totalMinor: r(500),
        paidMinor: 0,
        provenance: "manual",
      },
    );
    await replaceAllBusinessData(before);
    const payment = await recordCustomerPayment({
      customerId: customer.id,
      amountMinor: r(1200),
      paidAt: "2026-12-10",
      reference: "PAY-C",
    });
    await allocatePayment(payment.id, "invoice", "inv-c1", r(1000));
    await allocatePayment(payment.id, "invoice", "inv-c2", r(200));
    const after = await getAllBusinessData();
    expect(
      paymentRemaining(
        after.paymentRecords.find((p) => p.id === payment.id)!,
        after.paymentAllocations,
      ),
    ).toBe(0);
    expect(after.invoices.find((inv) => inv.id === "inv-c1")?.status).toBe(
      "paid",
    );
    expect(after.invoices.find((inv) => inv.id === "inv-c2")?.paidMinor).toBe(
      r(200),
    );
    const ledger = buildCustomerLedger(after, customer.id, "2026-12-18")!;
    expect(ledger.outstandingMinor).toBe(r(300));
  });

  it("builds receivables aging with inspectable rows and opening balances", async () => {
    const customer = await saveCustomer({ displayName: "Customer D" });
    await setCustomerOpeningBalance(customer.id, r(400), "2026-11-01");
    const before = await getAllBusinessData();
    before.invoices.push({
      id: "inv-d",
      customerId: customer.id,
      invoiceNumber: "INV-D",
      issueDate: "2026-12-01",
      dueDate: "2026-12-10",
      status: "unpaid",
      currency: "PKR",
      discountMinor: 0,
      shippingMinor: 0,
      manualTaxMinor: 0,
      totalMinor: r(1000),
      paidMinor: 0,
      provenance: "manual",
    });
    await replaceAllBusinessData(before);
    const report = buildReceivablesAging(
      await getAllBusinessData(),
      "2026-12-18",
    );
    expect(report.buckets["8_15"].amountMinor).toBe(r(1000));
    expect(report.buckets["30_plus"].amountMinor).toBe(r(400));
    expect(report.buckets["30_plus"].rows[0].label).toContain(
      "opening balance",
    );
  });

  it("reverses adjustments with an opposite entry rather than deleting history", async () => {
    const customer = await saveCustomer({ displayName: "Customer E" });
    const credit = await addLedgerAdjustment({
      partyType: "customer",
      partyId: customer.id,
      kind: "credit_note",
      amountMinor: r(200),
      currency: "PKR",
      date: "2026-12-10",
      reason: "Discount",
    });
    await reverseLedgerAdjustment(credit.id, "Recorded in error");
    const after = await getAllBusinessData();
    expect(after.ledgerAdjustments).toHaveLength(2);
    expect(
      after.ledgerAdjustments.find((item) => item.id === credit.id),
    ).toBeTruthy();
    const ledger = buildCustomerLedger(after, customer.id, "2026-12-18")!;
    expect(ledger.adjustmentsMinor).toBe(0);
  });

  it("creates invoices for a customer through the shared order/invoice flow", async () => {
    const data = await getAllBusinessData();
    const product = data.products[0];
    const customer = await saveCustomer({ displayName: "Customer F" });
    const order = await createOrder({
      customerId: customer.id,
      items: [{ productId: product.id, quantity: 1, discountMinor: 0 }],
      discountMinor: 0,
      shippingMinor: 0,
      status: "confirmed",
    });
    const invoice = await createInvoiceFromOrder(order.id, false);
    const after = await getAllBusinessData();
    expect(invoice.orderId).toBe(order.id);
    expect(invoice.customerId).toBe(customer.id);
    expect(after.invoices.some((item) => item.id === invoice.id)).toBe(true);
    expect(buildCustomerLedger(after, customer.id)?.invoicedMinor).toBe(invoice.totalMinor);
  });
});

describe("supplier Khata", () => {
  it("keeps aging totals separate by currency and exposes party/source IDs", async () => {
    const data = emptyData();
    await replaceAllBusinessData(data);
    const supplier = await saveSupplier({ name: "Currency Supplier" });
    const current = await getAllBusinessData();
    current.supplierBills.push({ id: "bill-pkr", supplierId: supplier.id, billNumber: "PKR-45", issueDate: "2026-12-01", dueDate: "2026-12-10", amountMinor: r(45000), currency: "PKR", status: "unpaid", provenance: "manual", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" });
    current.supplierBills.push({ id: "bill-usd", supplierId: supplier.id, billNumber: "USD-500", issueDate: "2026-12-01", dueDate: "2026-12-10", amountMinor: 50000, currency: "USD", status: "unpaid", provenance: "manual", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" });
    await replaceAllBusinessData(current);

    const aging = buildPayablesAging(await getAllBusinessData(), "2026-12-18");
    expect(aging.totalsByCurrency).toEqual({ PKR: r(45000), USD: 50000 });
    expect(aging.totalOutstandingMinor).toBe(r(45000));
    expect(aging.buckets["8_15"].rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ targetId: "bill-pkr", partyId: supplier.id, currency: "PKR", outstandingMinor: r(45000) }),
      expect.objectContaining({ targetId: "bill-usd", partyId: supplier.id, currency: "USD", outstandingMinor: 50000 }),
    ]));
  });

  it("builds supplier ledger with opening payable, bill, payment and partial allocation", async () => {
    const data = emptyData();
    await replaceAllBusinessData(data);
    const supplier = await saveSupplier({
      name: "Supplier A",
      openingBalanceMinor: r(300),
      openingDueDate: "2026-12-01",
    });
    const bill = await saveSupplierBill({
      supplierId: supplier.id,
      billNumber: "BILL-1",
      issueDate: "2026-12-05",
      dueDate: "2026-12-15",
      amountMinor: r(1500),
    });
    const payment = await recordSupplierPayment({
      supplierId: supplier.id,
      amountMinor: r(700),
      paidAt: "2026-12-10",
      reference: "SPAY-1",
    });
    await allocatePayment(payment.id, "supplier_bill", bill.id, r(700));
    const after = await getAllBusinessData();
    expect(
      supplierBillOutstanding(after.supplierBills[0], after.paymentAllocations),
    ).toBe(r(800));
    const ledger = buildSupplierLedger(after, supplier.id, "2026-12-18")!;
    // opening 300 + bill 1500 - payment 700 = 1100
    expect(ledger.outstandingMinor).toBe(r(1100));
    expect(ledger.billedMinor).toBe(r(1500));
    expect(ledger.paidMinor).toBe(r(700));
    expect(after.supplierBills[0].status).toBe("partly_paid");
  });

  it("allocates one supplier payment to multiple bills and computes payables aging", async () => {
    const supplier = await saveSupplier({ name: "Supplier B" });
    const bill1 = await saveSupplierBill({
      supplierId: supplier.id,
      billNumber: "B1",
      issueDate: "2026-12-01",
      dueDate: "2026-12-10",
      amountMinor: r(1000),
    });
    const bill2 = await saveSupplierBill({
      supplierId: supplier.id,
      billNumber: "B2",
      issueDate: "2026-12-02",
      dueDate: "2026-12-20",
      amountMinor: r(500),
    });
    const payment = await recordSupplierPayment({
      supplierId: supplier.id,
      amountMinor: r(1200),
      paidAt: "2026-12-10",
      reference: "SPAY-B",
    });
    await allocatePayment(payment.id, "supplier_bill", bill1.id, r(900));
    await allocatePayment(payment.id, "supplier_bill", bill2.id, r(300));
    await expect(
      allocatePayment(payment.id, "supplier_bill", bill2.id, r(1)),
    ).rejects.toThrow(/exceed/);
    const after = await getAllBusinessData();
    const aging = buildPayablesAging(after, "2026-12-18");
    expect(aging.buckets["8_15"].amountMinor).toBe(r(100));
    expect(aging.buckets["not_due"].amountMinor).toBe(r(200));
  });
});

describe("recurring obligations", () => {
  it("advances dates per frequency (including month-end clamping)", () => {
    expect(advanceRecurringDate("2026-12-01", { frequency: "weekly" })).toBe(
      "2026-12-08",
    );
    expect(advanceRecurringDate("2026-12-01", { frequency: "monthly" })).toBe(
      "2027-01-01",
    );
    expect(advanceRecurringDate("2026-12-01", { frequency: "quarterly" })).toBe(
      "2027-03-01",
    );
    expect(advanceRecurringDate("2026-12-01", { frequency: "yearly" })).toBe(
      "2027-12-01",
    );
    expect(advanceRecurringDate("2026-01-31", { frequency: "monthly" })).toBe(
      "2026-02-28",
    );
    expect(
      advanceRecurringDate("2026-12-01", {
        frequency: "custom",
        customIntervalDays: 10,
      }),
    ).toBe("2026-12-11");
    expect(obligationKindForCategory("rent")).toBe("rent");
    expect(obligationKindForCategory("salaries")).toBe("salary");
  });

  it("generates occurrences exactly once and never duplicates", () => {
    const template: RecurringObligation = {
      id: "rec-1",
      name: "Rent",
      category: "rent",
      amountMinor: r(10000),
      currency: "PKR",
      frequency: "monthly",
      startDate: "2026-12-01",
      nextDueDate: "2026-12-01",
      status: "active",
      createdAt: "",
      updatedAt: "",
    };
    const first = generateOccurrences(template, [], "2027-02-15");
    expect(first.created.map((obligation) => obligation.dueDate)).toEqual([
      "2026-12-01",
      "2027-01-01",
      "2027-02-01",
    ]);
    expect(first.nextDueDate).toBe("2027-03-01");
    // Re-running with the already generated obligations produces nothing new
    const second = generateOccurrences(
      { ...template, nextDueDate: "2026-12-01" },
      first.created,
      "2027-02-15",
    );
    expect(second.created).toHaveLength(0);
  });

  it("persists recurring obligations and generates occurrences into financialObligations", async () => {
    const data = emptyData();
    await replaceAllBusinessData(data);
    await saveRecurringObligation({
      name: "Shop rent",
      category: "rent",
      amountMinor: r(25000),
      currency: "PKR",
      frequency: "monthly",
      startDate: "2026-12-01",
      nextDueDate: "2026-12-01",
      status: "active",
    });
    const result = await generateRecurringOccurrences("2027-01-15");
    expect(result.created).toBe(2);
    const after = await getAllBusinessData();
    expect(
      after.financialObligations.filter(
        (obligation) => obligation.recurringSourceId,
      ).length,
    ).toBe(2);
    // Refresh / regenerate must not duplicate
    const result2 = await generateRecurringOccurrences("2027-01-15");
    expect(result2.created).toBe(0);
    expect((await getAllBusinessData()).financialObligations.length).toBe(2);
  });

  it("supports marking occurrences paid and skipping, and appears in Cash Flow Radar", async () => {
    const data = emptyData();
    await replaceAllBusinessData(data);
    await setMinCashBuffer(r(50000));
    const before = await getAllBusinessData();
    before.financialObligations.push({
      id: "opening-cash",
      name: "Opening cash",
      amountMinor: r(100000),
      currency: "PKR",
      dueDate: "2026-12-18",
      kind: "other_receivable",
      status: "received",
      certainty: "actual",
      sourceKey: "opening-cash",
    });
    await replaceAllBusinessData(before);
    await saveRecurringObligation({
      name: "Salaries",
      category: "salaries",
      amountMinor: r(60000),
      currency: "PKR",
      frequency: "monthly",
      startDate: "2026-12-20",
      nextDueDate: "2026-12-20",
      status: "active",
    });
    await generateRecurringOccurrences("2026-12-31");
    const after = await getAllBusinessData();
    const occurrences = after.financialObligations.filter(
      (obligation) => obligation.recurringSourceId,
    );
    expect(occurrences.length).toBeGreaterThanOrEqual(1);
    const forecast = buildCashFlowForecast(
      { ...after, businessProfiles: after.businessProfiles },
      { startDate: "2026-12-18", horizonDays: 30 },
    );
    expect(forecast.events.some((event) => event.label === "Salaries")).toBe(
      true,
    );
    expect(forecast.lowBalanceThresholdMinor).toBe(r(50000));
    expect(forecast.runway.lowestBalanceMinor).toBe(r(40000));

    await markOccurrencePaid(occurrences[0].id);
    const paid = (await getAllBusinessData()).financialObligations.find(
      (obligation) => obligation.id === occurrences[0].id,
    )!;
    expect(paid.status).toBe("paid");
    await expect(skipOccurrence(occurrences[0].id)).resolves.toBeUndefined();
    const skipped = (await getAllBusinessData()).financialObligations.find(
      (obligation) => obligation.id === occurrences[0].id,
    )!;
    expect(skipped.status).toBe("skipped");
  });
});

describe("cash flow runway and scenario", () => {
  it("computes lowest balance, runway and supports supplier payment date changes", () => {
    const data = createDemoBusinessData();
    const forecast = buildCashFlowForecast(data);
    expect(forecast.closingMinor).toBe(r(80250));
    expect(forecast.runway.lowestBalanceMinor).toBeLessThanOrEqual(forecast.closingMinor);
    expect(forecast.runway.lowestBalanceDate).toBe(forecast.days.reduce((lowest, day) => day.closingMinor < lowest.closingMinor ? day : lowest, forecast.days[0]).date);
    expect(forecast.runway.daysUntilNegative).toBeNull();
    const overrides = getDefaultScenarioOverrides(data);
    const changed = buildCashFlowForecast(data, {
      overrides: {
        ...overrides,
        supplierObligationId: "cash-supplier-20000",
        supplierDate: "2026-12-28",
      },
    });
    expect(
      changed.events.find((event) => event.sourceId === "cash-supplier-20000")
        ?.date,
    ).toBe("2026-12-28");
  });

  it("persists minimum cash buffer per business profile", async () => {
    await setMinCashBuffer(r(50000));
    const data = await getAllBusinessData();
    expect(data.businessProfiles[0].minCashBufferMinor).toBe(r(50000));
    const forecast = buildCashFlowForecast(data);
    expect(forecast.lowBalanceThresholdMinor).toBe(r(50000));
  });

  it("includes a customer created via Khata in the ledger view", async () => {
    const customer: Customer = await saveCustomer({
      displayName: "Ledger Customer",
    });
    const data = await getAllBusinessData();
    expect(buildCustomerLedger(data, customer.id)?.outstandingMinor).toBe(0);
  });
});
