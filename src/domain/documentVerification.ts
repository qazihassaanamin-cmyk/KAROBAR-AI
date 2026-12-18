import type {
  DocumentValidationIssue,
  DocumentVerificationStatus,
  ExtractedDocumentFields,
  SourceDocument,
} from "../types/data";

/**
 * Receipt and source-document verification rules.
 *
 * A document is never marked "verified" automatically. Extraction only
 * suggests values; validation detects problems; a human must confirm.
 * These are pure functions — no file/blob access — so they are easy to test.
 */

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_DOCUMENT_TYPES: Array<{
  mime: string;
  ext: string;
  label: string;
}> = [
  { mime: "image/jpeg", ext: "jpg", label: "JPG" },
  { mime: "image/jpeg", ext: "jpeg", label: "JPEG" },
  { mime: "image/png", ext: "png", label: "PNG" },
  { mime: "image/webp", ext: "webp", label: "WebP" },
  { mime: "application/pdf", ext: "pdf", label: "PDF" },
];

export function isAllowedDocumentFileName(fileName: string): boolean {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return ALLOWED_DOCUMENT_TYPES.some((type) => type.ext === ext);
}

function matchesMagicBytes(bytes: Uint8Array, mime: string): boolean {
  // JPEG: FF D8 FF
  if (mime === "image/jpeg")
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (mime === "image/png")
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  // WebP: "RIFF" .... "WEBP"
  if (mime === "image/webp") {
    if (bytes.length < 12) return false;
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  // PDF: "%PDF"
  if (mime === "application/pdf")
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46
    );
  return false;
}

export interface FileValidationResult {
  valid: boolean;
  mimeType?: string;
  extension?: string;
  reason?: string;
}

/** Validates file type (extension + magic bytes) and size. Never executes the file. */
export function validateDocumentFile(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  bytes: Uint8Array;
}): FileValidationResult {
  const extension = input.fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!extension) return { valid: false, reason: "The file has no extension." };
  const allowed = ALLOWED_DOCUMENT_TYPES.find((type) => type.ext === extension);
  if (!allowed)
    return {
      valid: false,
      reason: "Only JPG, JPEG, PNG, WebP and PDF files are accepted.",
    };
  if (input.sizeBytes <= 0)
    return { valid: false, reason: "The file is empty." };
  if (input.sizeBytes > MAX_DOCUMENT_SIZE_BYTES)
    return { valid: false, reason: "The file exceeds the 10 MB limit." };
  if (!matchesMagicBytes(input.bytes, allowed.mime)) {
    return {
      valid: false,
      reason: `The file contents do not match a valid ${allowed.label} file.`,
    };
  }
  return { valid: true, mimeType: allowed.mime, extension };
}

export function validateDocumentFileFromArrayBuffer(
  fileName: string,
  mimeType: string,
  buffer: ArrayBuffer,
): FileValidationResult {
  return validateDocumentFile({
    fileName,
    mimeType,
    sizeBytes: buffer.byteLength,
    bytes: new Uint8Array(buffer),
  });
}

const hasValue = (value: string | number | undefined | null): boolean =>
  !(
    value === undefined ||
    value === null ||
    value === "" ||
    (typeof value === "number" && !Number.isFinite(value))
  );

const round2 = (value: number) => Math.round(value * 100) / 100;
const ROUNDING_TOLERANCE = 0.01;

/** Checks a single document's fields and returns validation issues. */
export function validateDocumentFields(
  fields: ExtractedDocumentFields,
  siblingDocuments: SourceDocument[],
  documentId?: string,
): DocumentValidationIssue[] {
  const issues: DocumentValidationIssue[] = [];

  if (!fields.date)
    issues.push({
      code: "missing_date",
      message: "The document date is missing.",
      severity: "warning",
    });
  if (!hasValue(fields.vendor))
    issues.push({
      code: "missing_vendor",
      message: "The vendor or merchant name is missing.",
      severity: "warning",
    });
  if (!hasValue(fields.total))
    issues.push({
      code: "missing_total",
      message: "The document total is missing.",
      severity: "warning",
    });
  if (!fields.currency)
    issues.push({
      code: "missing_currency",
      message: "The document currency is missing.",
      severity: "warning",
    });

  const currency = fields.currency?.trim().toUpperCase();
  if (currency && currency !== "PKR") {
    issues.push({
      code: "currency_inconsistency",
      message: `Currency ${currency} differs from the workspace base currency PKR; confirm the conversion.`,
      severity: "warning",
    });
  }

  // Negative / suspicious values
  const numericFields: Array<[string, number | undefined]> = [
    ["subtotal", fields.subtotal],
    ["tax", fields.tax],
    ["fee", fields.fee],
    ["total", fields.total],
  ];
  for (const [label, value] of numericFields) {
    if (typeof value === "number" && value < 0)
      issues.push({
        code: "negative_value",
        message: `The ${label} cannot be negative.`,
        severity: "error",
      });
  }

  // Line-item mismatch
  if (fields.lineItems && fields.lineItems.length) {
    const computed = round2(
      fields.lineItems.reduce((sum, item) => {
        if (typeof item.lineTotal === "number") return sum + item.lineTotal;
        if (
          typeof item.quantity === "number" &&
          typeof item.unitPrice === "number"
        )
          return sum + item.quantity * item.unitPrice;
        return sum;
      }, 0),
    );
    if (
      hasValue(fields.subtotal) &&
      Math.abs(computed - (fields.subtotal as number)) > ROUNDING_TOLERANCE
    ) {
      issues.push({
        code: "line_item_mismatch",
        message: `Line items total ${computed.toFixed(2)} does not match the subtotal ${(fields.subtotal as number).toFixed(2)}.`,
        severity: "error",
      });
    } else if (
      !hasValue(fields.subtotal) &&
      hasValue(fields.total) &&
      Math.abs(computed - (fields.total as number)) > ROUNDING_TOLERANCE
    ) {
      issues.push({
        code: "line_item_mismatch",
        message: `Line items total ${computed.toFixed(2)} does not match the total ${(fields.total as number).toFixed(2)}.`,
        severity: "warning",
      });
    }
  }

  // Subtotal + tax + fee should equal total
  if (hasValue(fields.subtotal) && hasValue(fields.total)) {
    const expected = round2(
      (fields.subtotal as number) + (fields.tax ?? 0) + (fields.fee ?? 0),
    );
    if (Math.abs(expected - (fields.total as number)) > ROUNDING_TOLERANCE) {
      issues.push({
        code: "total_mismatch",
        message: `Subtotal + tax + fee (${expected.toFixed(2)}) does not match the total (${(fields.total as number).toFixed(2)}).`,
        severity: "error",
      });
    }
  }

  // Duplicate reference (same documentReference on another document)
  if (fields.documentReference && fields.documentReference.trim()) {
    const reference = fields.documentReference.trim().toLowerCase();
    const duplicate = siblingDocuments.some(
      (existing) =>
        existing.id !== documentId &&
        (
          existing.confirmedFields?.documentReference ??
          existing.extractedFields?.documentReference
        )
          ?.trim()
          .toLowerCase() === reference,
    );
    if (duplicate)
      issues.push({
        code: "duplicate_reference",
        message: `The document reference "${fields.documentReference.trim()}" is already used on another document.`,
        severity: "error",
      });
  }

  return issues;
}

/** Derives the default status from validation: serious problems are flagged, otherwise needs_review. */
export function deriveStatusFromValidation(
  issues: DocumentValidationIssue[],
): DocumentVerificationStatus {
  if (issues.some((issue) => issue.severity === "error")) return "flagged";
  return "needs_review";
}

export function hasBlockingErrors(issues: DocumentValidationIssue[]): boolean {
  return issues.some((issue) => issue.severity === "error");
}

/**
 * A document may only be marked verified when: it has no blocking errors,
 * a human has explicitly confirmed, and required fields (date, total, vendor,
 * currency) are present.
 */
export function canMarkVerified(
  fields: ExtractedDocumentFields,
  issues: DocumentValidationIssue[],
  confirmedByUser: boolean,
): boolean {
  if (!confirmedByUser) return false;
  if (hasBlockingErrors(issues)) return false;
  const requiredPresent =
    Boolean(fields.date) &&
    hasValue(fields.total) &&
    hasValue(fields.vendor) &&
    Boolean(fields.currency);
  return requiredPresent;
}

export interface DuplicateFileCheckResult {
  duplicateDocumentIds: string[];
}

export function findDuplicateDocumentsByHash(
  fileHash: string,
  documents: SourceDocument[],
  excludeId?: string,
): DuplicateFileCheckResult {
  const duplicateDocumentIds = documents
    .filter((doc) => doc.id !== excludeId && doc.fileHash === fileHash)
    .map((doc) => doc.id);
  return { duplicateDocumentIds };
}

/** Compares two field sets to describe user edits (for the audit trail). */
export function describeFieldChanges(
  previous: ExtractedDocumentFields,
  next: ExtractedDocumentFields,
): Record<string, { from: unknown; to: unknown }> {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  const keys: Array<keyof ExtractedDocumentFields> = [
    "vendor",
    "documentReference",
    "date",
    "currency",
    "subtotal",
    "tax",
    "fee",
    "total",
    "lineItems",
  ];
  for (const key of keys) {
    const before = previous[key];
    const after = next[key];
    if (JSON.stringify(before) !== JSON.stringify(after))
      changes[key] = { from: before, to: after };
  }
  return changes;
}

/**
 * Lightweight extraction suggestion. This is NOT OCR and is not authoritative:
 * it only parses simple patterns from a file name (a common naming convention
 * such as "vendor 2026-12-01 1250.00 total.pdf"). Whatever it suggests must be
 * reviewed and confirmed by a human, and it never auto-verifies a document.
 */
export function suggestFieldsFromFileName(
  fileName: string,
): ExtractedDocumentFields {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .trim();
  const fields: ExtractedDocumentFields = {};
  const dateMatch = base.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (dateMatch) fields.date = dateMatch[1];
  const withoutDate = base
    .replace(/\b\d{4}-\d{2}-\d{2}\b/, " ")
    .replace(/\b(?:ref|inv|no)[-\s]?[A-Za-z0-9-]+/i, " ");
  const amountMatch = withoutDate.match(
    /(?:^|\s)(\d+(?:\.\d{1,2})?)(?=\s|$)/,
  );
  if (amountMatch) {
    const value = Number(amountMatch[1]);
    if (Number.isFinite(value) && value > 0) fields.total = value;
  }
  const refMatch = base.match(/\b(?:ref|inv|no)[-\s]?([A-Za-z0-9-]+)/i);
  if (refMatch) fields.documentReference = refMatch[1];
  const currencyMatch = base.match(/\b(PKR|USD|EUR|GBP|AED)\b/i);
  if (currencyMatch) fields.currency = currencyMatch[1].toUpperCase();
  else fields.currency = "PKR";
  const vendorCandidate = base
    .replace(dateMatch?.[0] ?? "", "")
    .replace(amountMatch?.[0] ?? "", "")
    .replace(refMatch?.[0] ?? "", "")
    .replace(/\b(PKR|USD|EUR|GBP|AED)\b/i, "")
    .trim();
  if (vendorCandidate) fields.vendor = vendorCandidate;
  return fields;
}
