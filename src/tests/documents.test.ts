import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { createDemoBusinessData } from "../data/demoData";
import {
  getAllBusinessData,
  replaceAllBusinessData,
} from "../services/database";
import {
  canMarkVerified,
  deriveStatusFromValidation,
  hasBlockingErrors,
  validateDocumentFields,
  validateDocumentFileFromArrayBuffer,
  suggestFieldsFromFileName,
} from "../domain/documentVerification";
import {
  editDocumentFields,
  getDocumentBlob,
  linkDocumentToBusinessRecord,
  linkDocumentToExpense,
  postExpenseFromVerifiedDocument,
  reviewDocument,
  saveExtractedFields,
  setDocumentStatus,
  uploadSourceDocument,
} from "../services/documentRepository";

// Minimal valid-looking file bytes for magic-byte checks.
const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const pngBytes = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const pdfBytes = new Uint8Array([
  0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34,
]);
const webpBytes = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
]);
const textBytes = new TextEncoder().encode("not an image");

const toBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;

beforeEach(async () => {
  await replaceAllBusinessData(createDemoBusinessData());
});

describe("document file validation", () => {
  it("accepts JPG, JPEG, PNG, WebP and PDF files", () => {
    expect(
      validateDocumentFileFromArrayBuffer(
        "a.jpg",
        "image/jpeg",
        toBuffer(jpegBytes),
      ).valid,
    ).toBe(true);
    expect(
      validateDocumentFileFromArrayBuffer(
        "a.jpeg",
        "image/jpeg",
        toBuffer(jpegBytes),
      ).valid,
    ).toBe(true);
    expect(
      validateDocumentFileFromArrayBuffer(
        "a.png",
        "image/png",
        toBuffer(pngBytes),
      ).valid,
    ).toBe(true);
    expect(
      validateDocumentFileFromArrayBuffer(
        "a.webp",
        "image/webp",
        toBuffer(webpBytes),
      ).valid,
    ).toBe(true);
    expect(
      validateDocumentFileFromArrayBuffer(
        "a.pdf",
        "application/pdf",
        toBuffer(pdfBytes),
      ).valid,
    ).toBe(true);
  });

  it("rejects unsupported types, mismatched content and oversized files", () => {
    expect(
      validateDocumentFileFromArrayBuffer(
        "a.exe",
        "application/octet-stream",
        toBuffer(textBytes),
      ).valid,
    ).toBe(false);
    const mismatched = validateDocumentFileFromArrayBuffer(
      "fake.png",
      "image/png",
      toBuffer(jpegBytes),
    );
    expect(mismatched.valid).toBe(false);
    expect(mismatched.reason).toMatch(/do not match/);
    const huge = new Uint8Array(10 * 1024 * 1024 + 1);
    huge.set(jpegBytes);
    const tooBig = validateDocumentFileFromArrayBuffer(
      "big.jpg",
      "image/jpeg",
      toBuffer(huge),
    );
    expect(tooBig.valid).toBe(false);
    expect(tooBig.reason).toMatch(/10 MB/);
  });
});

describe("document field validation", () => {
  it("flags missing date, total, vendor and currency as warnings (needs_review)", () => {
    const issues = validateDocumentFields({}, []);
    const codes = issues.map((issue) => issue.code);
    expect(codes).toContain("missing_date");
    expect(codes).toContain("missing_total");
    expect(codes).toContain("missing_vendor");
    expect(deriveStatusFromValidation(issues)).toBe("needs_review");
  });

  it("flags a subtotal + tax + fee mismatch as an error", () => {
    const issues = validateDocumentFields(
      {
        vendor: "X",
        date: "2026-12-01",
        currency: "PKR",
        subtotal: 100,
        tax: 10,
        total: 200,
      },
      [],
    );
    expect(
      issues.some(
        (issue) =>
          issue.code === "total_mismatch" && issue.severity === "error",
      ),
    ).toBe(true);
    expect(hasBlockingErrors(issues)).toBe(true);
    expect(deriveStatusFromValidation(issues)).toBe("flagged");
  });

  it("flags a line-item mismatch and negative values", () => {
    const issues = validateDocumentFields(
      {
        vendor: "X",
        date: "2026-12-01",
        currency: "PKR",
        subtotal: 120,
        total: 120,
        lineItems: [{ description: "Item", quantity: 2, unitPrice: 50 }],
      },
      [],
    );
    expect(issues.some((issue) => issue.code === "line_item_mismatch")).toBe(
      true,
    );
    const negative = validateDocumentFields(
      { vendor: "X", date: "2026-12-01", currency: "PKR", total: -5 },
      [],
    );
    expect(
      negative.some(
        (issue) =>
          issue.code === "negative_value" && issue.severity === "error",
      ),
    ).toBe(true);
  });

  it("flags duplicate document references and currency inconsistency", () => {
    const existing = [
      { id: "doc-1", confirmedFields: { documentReference: "INV-100" } },
    ] as never;
    const issues = validateDocumentFields(
      {
        vendor: "X",
        date: "2026-12-01",
        currency: "USD",
        subtotal: 10,
        total: 10,
        documentReference: "inv-100",
      },
      existing,
      "doc-2",
    );
    expect(issues.some((issue) => issue.code === "duplicate_reference")).toBe(
      true,
    );
    expect(
      issues.some((issue) => issue.code === "currency_inconsistency"),
    ).toBe(true);
  });

  it("only allows verified after confirmation with required fields and no blocking errors", () => {
    const goodFields = {
      vendor: "X",
      date: "2026-12-01",
      currency: "PKR",
      subtotal: 100,
      total: 100,
    };
    expect(canMarkVerified(goodFields, [], false)).toBe(false);
    expect(canMarkVerified(goodFields, [], true)).toBe(true);
    expect(canMarkVerified({ vendor: "X" }, [], true)).toBe(false);
    expect(
      canMarkVerified(
        goodFields,
        [{ code: "total_mismatch", message: "x", severity: "error" }],
        true,
      ),
    ).toBe(false);
  });

  it("suggests fields from a file name without verifying anything", () => {
    const suggestion = suggestFieldsFromFileName(
      "Acme 2026-12-01 ref-INV-42 1250.50 PKR.pdf",
    );
    expect(suggestion.date).toBe("2026-12-01");
    expect(suggestion.documentReference).toBe("INV-42");
    expect(suggestion.total).toBe(1250.5);
    expect(suggestion.currency).toBe("PKR");
  });
});

describe("document workflow and audit", () => {
  it("stores the original blob and starts a new document in needs_review (never verified)", async () => {
    const document = await uploadSourceDocument({
      fileName: "receipt.jpg",
      mimeType: "image/jpeg",
      buffer: toBuffer(jpegBytes),
      kind: "expense",
    });
    expect(document.status).toBe("needs_review");
    expect(document.confirmedByUser).toBe(false);
    const blob = await getDocumentBlob(document.id);
    expect(blob).not.toBeNull();
    expect(new Uint8Array(blob!.data)).toEqual(jpegBytes);
    expect(document.audit[0].action).toBe("uploaded");
  });

  it("rejects an invalid file before storing anything", async () => {
    await expect(
      uploadSourceDocument({
        fileName: "bad.txt",
        mimeType: "text/plain",
        buffer: toBuffer(textBytes),
        kind: "expense",
      }),
    ).rejects.toThrow(/accepted|valid|Only/);
    const data = await getAllBusinessData();
    expect(data.sourceDocuments).toHaveLength(0);
  });

  it("flags an identical duplicate file by content hash", async () => {
    await uploadSourceDocument({
      fileName: "a.jpg",
      mimeType: "image/jpeg",
      buffer: toBuffer(jpegBytes),
      kind: "expense",
    });
    const second = await uploadSourceDocument({
      fileName: "b.jpg",
      mimeType: "image/jpeg",
      buffer: toBuffer(jpegBytes),
      kind: "expense",
    });
    expect(second.status).toBe("flagged");
    expect(
      second.validationIssues.some(
        (issue) => issue.code === "duplicate_document",
      ),
    ).toBe(true);
  });

  it("extraction alone does not verify; editing requires re-confirmation; audit records everything", async () => {
    const document = await uploadSourceDocument({
      fileName: "r.png",
      mimeType: "image/png",
      buffer: toBuffer(pngBytes),
      kind: "supplier_bill",
    });
    await saveExtractedFields(document.id, {
      vendor: "Acme",
      date: "2026-12-01",
      currency: "PKR",
      subtotal: 100,
      total: 100,
    });
    let stored = (await getAllBusinessData()).sourceDocuments.find(
      (item) => item.id === document.id,
    )!;
    expect(stored.status).toBe("needs_review");
    expect(stored.confirmedByUser).toBe(false);

    await editDocumentFields(document.id, {
      vendor: "Acme Supplies",
      total: 150,
      subtotal: 150,
    });
    stored = (await getAllBusinessData()).sourceDocuments.find(
      (item) => item.id === document.id,
    )!;
    expect(stored.confirmedFields?.vendor).toBe("Acme Supplies");
    expect(stored.confirmedByUser).toBe(false);

    await setDocumentStatus(document.id, "verified", {
      confirm: true,
      note: "Confirmed",
    });
    stored = (await getAllBusinessData()).sourceDocuments.find(
      (item) => item.id === document.id,
    )!;
    expect(stored.status).toBe("verified");
    expect(stored.confirmedByUser).toBe(true);
    const actions = stored.audit.map((entry) => entry.action);
    expect(actions).toContain("uploaded");
    expect(actions).toContain("fields_extracted");
    expect(actions).toContain("fields_edited");
    expect(actions).toContain("confirmed");
    expect(actions).toContain("status_changed");
    expect(stored.audit.some((entry) => entry.newStatus === "verified")).toBe(
      true,
    );
  });

  it("refuses to verify when validation has blocking errors and supports needs_review / flagged transitions", async () => {
    const document = await uploadSourceDocument({
      fileName: "m.jpg",
      mimeType: "image/jpeg",
      buffer: toBuffer(jpegBytes),
      kind: "expense",
    });
    await editDocumentFields(document.id, {
      vendor: "Acme",
      date: "2026-12-01",
      currency: "PKR",
      subtotal: 100,
      tax: 10,
      total: 999,
    });
    await expect(
      setDocumentStatus(document.id, "verified", { confirm: true }),
    ).rejects.toThrow(/blocking validation errors|only be verified/);

    await setDocumentStatus(document.id, "flagged", {
      note: "Total does not add up",
    });
    let stored = (await getAllBusinessData()).sourceDocuments.find(
      (item) => item.id === document.id,
    )!;
    expect(stored.status).toBe("flagged");

    await setDocumentStatus(document.id, "needs_review", {
      note: "Re-checking",
    });
    stored = (await getAllBusinessData()).sourceDocuments.find(
      (item) => item.id === document.id,
    )!;
    expect(stored.status).toBe("needs_review");

    await editDocumentFields(document.id, { total: 110 });
    await reviewDocument(document.id);
    stored = (await getAllBusinessData()).sourceDocuments.find(
      (item) => item.id === document.id,
    )!;
    expect(stored.status).toBe("needs_review");
  });

  it("links a document to an existing expense without duplicating the expense record", async () => {
    const before = await getAllBusinessData();
    const expense = before.expenses[0];
    const document = await uploadSourceDocument({
      fileName: "exp.png",
      mimeType: "image/png",
      buffer: toBuffer(pngBytes),
      kind: "expense",
    });
    await linkDocumentToExpense(document.id, expense.id, "expense");
    const after = await getAllBusinessData();
    expect(after.expenses).toHaveLength(before.expenses.length);
    expect(
      after.expenses.find((item) => item.id === expense.id)?.documentId,
    ).toBe(document.id);
    expect(
      after.sourceDocuments.find((item) => item.id === document.id)
        ?.linkedExpenseId,
    ).toBe(expense.id);
  });

  it("does not post to the ledger before verification, and posts once after verification", async () => {
    const before = await getAllBusinessData();
    const document = await uploadSourceDocument({
      fileName: "bill.pdf",
      mimeType: "application/pdf",
      buffer: toBuffer(pdfBytes),
      kind: "supplier_bill",
    });
    await editDocumentFields(document.id, {
      vendor: "Acme",
      date: "2026-12-01",
      currency: "PKR",
      subtotal: 500,
      total: 500,
    });
    await expect(postExpenseFromVerifiedDocument(document.id)).rejects.toThrow(
      /verified/,
    );
    expect((await getAllBusinessData()).expenses).toHaveLength(
      before.expenses.length,
    );

    await setDocumentStatus(document.id, "verified", { confirm: true });
    const expenseId = await postExpenseFromVerifiedDocument(document.id);
    const after = await getAllBusinessData();
    expect(after.expenses.some((item) => item.id === expenseId)).toBe(true);
    expect(
      after.expenses.find((item) => item.id === expenseId)?.amountMinor,
    ).toBe(50000);
    expect(
      after.sourceDocuments.find((item) => item.id === document.id)
        ?.linkedExpenseId,
    ).toBe(expenseId);
    await expect(postExpenseFromVerifiedDocument(document.id)).rejects.toThrow(/already been posted/i);
    expect((await getAllBusinessData()).expenses.filter((item) => item.documentId === document.id)).toHaveLength(1);
  });

  it("links reviewed source documents to existing bill, purchase, and payment records without posting extracted values", async () => {
    const data = await getAllBusinessData();
    const supplier = { id: 'doc-test-supplier', name: 'Document Supplier', openingBalanceMinor: 0, provenance: 'manual' as const, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' };
    const bill = { id: 'doc-test-bill', supplierId: supplier.id, billNumber: 'DOC-BILL', issueDate: '2026-12-01', amountMinor: 10000, currency: 'PKR' as const, status: 'unpaid' as const, provenance: 'manual' as const, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' };
    const payment = { id: 'doc-test-payment', payerType: 'supplier' as const, payerReference: supplier.name, supplierId: supplier.id, paidAt: '2026-12-02', amountMinor: 10000, currency: 'PKR' as const, method: 'manual' as const, provenance: 'manual' as const };
    const purchaseOrder = { id: 'doc-test-po', poNumber: 'DOC-PO', supplierId: supplier.id, locationId: data.locations?.[0]?.id ?? 'location', orderDate: '2026-12-01', status: 'ordered' as const, currency: 'PKR' as const, expectedShippingMinor: 0, expectedOtherCostMinor: 0, provenance: 'manual' as const, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' };
    data.suppliers.push(supplier);
    data.supplierBills.push(bill);
    data.paymentRecords.push(payment);
    data.purchaseOrders = [...(data.purchaseOrders ?? []), purchaseOrder];
    await replaceAllBusinessData(data);
    const originalExpenseCount = data.expenses.length;
    const document = await uploadSourceDocument({ fileName: 'purchase-proof.pdf', mimeType: 'application/pdf', buffer: toBuffer(pdfBytes), kind: 'supplier_bill' });
    await editDocumentFields(document.id, { vendor: supplier.name, documentReference: bill.billNumber, date: '2026-12-01', currency: 'PKR', total: 999 });
    await linkDocumentToBusinessRecord(document.id, 'supplier_bill', bill.id);
    await linkDocumentToBusinessRecord(document.id, 'payment', payment.id);
    await linkDocumentToBusinessRecord(document.id, 'purchase', purchaseOrder.id);
    expect((await getAllBusinessData()).sourceDocuments.find(d=>d.id===document.id)?.status).toBe('needs_review');
    await editDocumentFields(document.id, {vendor:'Document Supplier',date:'2026-12-01',currency:'PKR',total:100});
    await setDocumentStatus(document.id, 'verified', {confirm:true});
    await expect(postExpenseFromVerifiedDocument(document.id)).rejects.toThrow(/already linked/);
    const after = await getAllBusinessData();
    const linked = after.sourceDocuments.find((item) => item.id === document.id)!;
    expect(linked.linkedSupplierBillId).toBe(bill.id);
    expect(linked.linkedPaymentRecordId).toBe(payment.id);
    expect(linked.linkedPurchaseOrderId).toBe(purchaseOrder.id);
    expect(linked.status).toBe('verified');
    expect(after.expenses).toHaveLength(originalExpenseCount);
  });
});

