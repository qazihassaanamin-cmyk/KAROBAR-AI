# KAROBAR IQ — Receipt & Source-Document Verification

A document-verification workflow that attaches original source documents to business records, lets a user check and confirm the details, and keeps a full audit trail. Extraction is **suggestive only**; a document is never marked `verified` automatically.

---

## 1. How attachments connect to existing records (no duplicates)

- Each document is a `SourceDocument` in the shared snapshot (`sourceDocuments`), with its original file stored **unchanged** as a binary `DocumentBlob` in the `documentBlobs` IndexedDB store (keyed by `documentId`).
- A document may be **linked to an existing expense** (`Expense.documentId` + `Expense.documentKind`), so no expense record is duplicated when attaching a receipt. Linking/unlinking only changes references, not totals.
- A new ledger expense is created **only** by `postExpenseFromVerifiedDocument()`, which requires the document to already be `verified` (validated + human-confirmed). Until then the ledger is unchanged.
- A file's **SHA-256 hash** is stored; an identical upload is detected and flagged as a duplicate document.

## 2. Statuses (exact)

| Status         | Meaning                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| `needs_review` | Default after upload. Information is incomplete or unconfirmed.                                       |
| `flagged`      | A serious problem exists (blocking validation error, duplicate reference or duplicate file).          |
| `verified`     | Validation passed, required fields are present, and a **human explicitly confirmed** the information. |

`deriveStatusFromValidation`: any `error`-severity issue → `flagged`; otherwise `needs_review`. `verified` is only reachable through `setDocumentStatus(id, 'verified', { confirm: true })`, which enforces `canMarkVerified` (no blocking errors + required fields + `confirmedByUser`).

## 3. Attachment validation

- Accepted types: JPG, JPEG, PNG, WebP (where supported) and PDF — checked by extension **and** magic bytes.
- Maximum file size: 10 MB (`MAX_DOCUMENT_SIZE_BYTES`).
- Empty, mismatched-content, unsupported and oversized files are rejected before storage.
- Uploaded files are never executed; spreadsheets/macros are not accepted as documents.

## 4. Extraction

`ExtractedDocumentFields` supports vendor, date, document reference, currency, subtotal, tax, fee, total, and line items (description, quantity, unit price, line total). Extraction is stored as `extractedFields` and **must be reviewed and confirmed** — it is never posted to the ledger automatically. A lightweight `suggestFieldsFromFileName()` helper (non-OCR, clearly labelled) can pre-fill suggestions from common file naming.

## 5. Validation checks (`validateDocumentFields`)

Missing date / total / vendor / currency (warning → `needs_review`); subtotal + tax + fee ≠ total (error → `flagged`); line-item total ≠ subtotal/total (error/warning); negative values (error); currency ≠ PKR (warning); duplicate document reference across documents (error); duplicate file by hash (error, on upload). Rounding tolerance is ±0.01.

## 6. Audit trail

Every `SourceDocument` keeps an `audit` list of `DocumentAuditEntry`: upload, extraction saved, fields edited, status change (previous → new), confirmation, link/unlink, with timestamp, actor (`system`/`user`), note and a `changes` snapshot. The original blob is never overwritten when fields are edited.

## 7. What verification does and does not mean

Verification means the required information was checked against the application's validation rules and confirmed by a person. It **does not** guarantee that the source document is authentic in every real-world sense. OCR is treated as a secondary assistant, not the source of truth.

## 8. Limitations

- No OCR engine is bundled; extraction is manual/suggestion only. PDF/image text extraction is a later enhancement.
- Documents are stored locally in IndexedDB and are not synchronised across devices.
- Backups include `sourceDocuments` and `documentBlobs` (optional in older backups, defaulting to empty).
