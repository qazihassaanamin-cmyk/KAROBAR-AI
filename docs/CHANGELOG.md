# Changelog

## Workstream C — Parent products, variants and purchasing

- Added parent-product catalogue metadata and sellable `ProductVariant` SKUs with independent barcodes, prices/costs, reorder points, optional weight, location balances and dated cost history. Catalogue search supports product/SKU/barcode text; duplicate barcodes are highlighted and SKU labels can be printed.
- Added IndexedDB version-7 stores for locations, variants, balances, purchase orders/lines, goods receipts/lines, landed-cost allocations and purchase returns. Legacy one-SKU products migrate to a default variant/location while retaining product IDs and historical order/invoice/movement links. Invalid migrations abort the upgrade transaction; legacy backup restore uses the same normalization.
- Added catalogue and purchasing repositories/pages. Purchase orders change incoming quantities only; partial goods receipts post stock once, quarantine damaged units, update moving weighted-average cost, and reject over-receipts/duplicate source keys. Linked supplier bills/payments affect payables only. Landed costs update variant cost/history; purchase returns update stock and can apply a supplier credit note.
- Extended Sales & Inventory for variant/location-aware orders, stock movements, returns and invoices; added per-variant profitability and inventory/purchase export rows.
- Documented that bulk catalogue import/mass edit, outgoing foreign supplier remittances, purchase-to-FX linking, and automatic purchase-obligation scheduling are not implemented. Purchasing and landed-cost entry is PKR-only.
- Added `src/tests/retailCatalogue.test.ts` (11 tests) for migration/rollback, legacy backup normalization, SKU/barcode behavior, location stock, partial and duplicate/over receipts, weighted-average costing, landed costs, bills/returns, and backup round trips.
- Latest verification: `npm test` passed (162 Vitest tests + 8 Node tests), `npm run lint` passed, and `npm run build` passed with a non-blocking large-bundle warning. No browser UI or deployed Vercel checks were performed.

## CSV/XLSX exports and release hardening (Priority 5)

- Added `src/services/exportService.ts`: report definitions and table builders for orders, invoices, customer ledgers, supplier ledgers, receivables aging, payables aging, settlement discrepancies, courier fee variance, expenses, product profitability, inventory, stock movements, FXTRACE, audit history and workspace backup. Column names follow `IMPORT_FORMATS.md` / `DATA_DICTIONARY.md`.
- Formula-injection protection: any cell beginning with `=`, `+`, `-`, `@`, tab or CR is prefixed with an apostrophe before being written to CSV or XLSX. Special characters are preserved (proper CSV quoting); identifiers are written as text so leading zeros are kept; empty reports produce headers only.
- Filters: date range, currency, status, customer, supplier, product, courier — applied per report; exports are read-only (records never modified).
- Added the **Exports** page (`src/features/ExportsPage.tsx`, `/exports` + nav): report picker, filter controls, row/column summary, preview table (first 20 rows), Export CSV / Export XLSX and Download full backup.
- Tests: `src/tests/exports.test.ts` (12 tests) covers formula injection, every report id, totals matching interface sums, filters (status/date/currency/customer/courier), special characters, empty reports, read-only guarantee, and XLSX round-trip.
- Docs: updated `README.md`, `docs/PRODUCTION_READINESS.md` (latest release readiness report), `docs/ROADMAP.md`, `docs/TEST_PLAN.md`, `docs/CHANGELOG.md`.

## SKU profitability and advanced FXTRACE (Priority 9 & 10)

- **Product types**: added optional `ProductLandedCost` (import, inbound transport, storage, outbound shipping, COD fee, payment-processing fee, promotion, damaged-stock loss, other landed cost), `costMethod`, `estimatedReturnRatePercent`, `returnCostMinor`, `damagedStockLossMinor`, `deliveryIncludesCourier` (prevents double-counting courier fees).
- **SKU profitability domain** (`src/domain/skuProfitability.ts`): landed cost, fees (configured or recorded actual courier fee), return-cost allocation, total unit cost, net contribution, contribution/gross margin, actual sales quantity, actual vs estimated return rate, total contribution, lowest-margin and loss-making SKU detection, actual-vs-estimated source labels, moving weighted-average inventory method, and `allocateOrderFee` (by quantity / revenue / equal / none).
- **Profitability Lab UI**: new per-SKU unit-economics section with cost breakdown, fees, return cost, net contribution, margins, sales qty, return rate (actual vs assumed), cost source, total contribution, lowest-margin SKU and loss-making list.
- **FXTRACE types**: `ExportInvoice` adds `platformFeeMinor`, `transferFeeMinor`, `conversionFeeMinor`, `otherFeeMinor`, `appliedExchangeRateMinorPerUnit`; `FXPayout` adds `payoutAmountMinor` (partial payouts) and `isPooledPayout`; added `FxPayoutAllocation` + `fxPayoutAllocations` store (DB version 6; backup accepts it optionally).
- **FX domain** (`src/domain/fxtrace.ts`): `calculateFxBreakdown` (foreign fee total, net payout, PKR at applied rate, expected at benchmark, realised rate, FX difference vs benchmark, FX-rate effect kept separate from fees, total spread), `validatePartialPayout`, `allocatePooledPayout`.
- **FX repository**: `saveFxRecord` handles the extra fee fields + applied rate; added `recordPartialPayout` (multiple payouts per invoice, capped at net payout) and `recordPooledPayout` (one bank credit split across invoices proportionally to foreign amounts, with explicit currency).
- **FXTRACE UI**: fee breakdown fields + applied rate in the form; card shows total foreign fees and a fees-vs-FX-rate-effect panel.
- **Tests** (`src/tests/skuFx.test.ts`, 10 tests): landed cost/contribution/margin/return rate, no double-count of courier fees, actual recorded courier fees, loss-making SKU + actual return rate, order-fee allocation methods, FX fee-vs-spread separation, invalid currency/fee/payout rejection, pooled allocation split, partial payout cap, pooled payout recording.
- **Docs**: updated `docs/FINANCIAL_CALCULATIONS.md`, `docs/DATA_DICTIONARY.md`, `docs/ROADMAP.md`, `README.md`.

## Khata, aging, recurring obligations and cash runway (Priority 7 & 8)

- Added types: `Supplier`, `SupplierBill`, `PaymentAllocation`, `LedgerAdjustment`, `RecurringObligation`; optional `Customer.openingBalanceMinor/openingDueDate`, `Invoice.customerId`, `PaymentRecord.supplierId/customerId/note/reversalOf` (+ `supplier` payer type), `FinancialObligation.recurringSourceId/occurrenceKey/category/payee/notes` (+ `skipped` status), `BusinessProfile.minCashBufferMinor`. New IndexedDB stores `suppliers`, `supplierBills`, `paymentAllocations`, `ledgerAdjustments`, `recurringObligations` (DB version 5); backup accepts them (optional → empty for older backups).
- Added `src/domain/khata.ts`: customer/supplier ledgers with running balance, due-date aging buckets (not due / 0–7 / 8–15 / 16–30 / 30+), receivables & payables aging reports with inspectable rows, invoice/bill outstanding helpers.
- Added `src/domain/recurring.ts`: frequency date advance (with month-end clamping), idempotent occurrence generation (generate-once via `recurringSourceId`+`occurrenceKey`) into `financialObligations`, category→obligation kind mapping.
- Added `src/services/khataRepository.ts`: customer opening balance, supplier/bill CRUD, customer & supplier payments (duplicate-posting guard), `allocatePayment` (many-to-many partial; prevents over-allocation on payment and target; currency check; updates invoice/bill status), `removePaymentAllocation`, `addLedgerAdjustment`/`reverseLedgerAdjustment` (opposite entry, never deletes history), recurring obligation save/status/generate, `markOccurrencePaid`, `skipOccurrence`, `setMinCashBuffer`.
- Extended `src/domain/cashFlow.ts`: `runway` (lowest balance + date, days until negative, runway days), low-balance threshold from `minCashBufferMinor`, supplier payment date scenario (`supplierObligationId`, `supplierDate`, `supplierDelayDays`).
- Added the **Khata & Aging** page (`src/features/KhataPage.tsx`, `/khata` + nav): customer & supplier ledgers, opening balances, bills, payments, payment allocation, adjustments, aging tables with drill-down, recurring obligations + occurrences. Extended Cash Flow Radar with a runway panel, minimum-cash-buffer control and supplier date scenario controls.
- Tests: `src/tests/khata.test.ts` covers aging buckets/overdue days, running-balance ledgers (opening/invoice/payment/credit note), allocation across multiple invoices/bills, over-allocation prevention, duplicate posting, aging reports, reversal via opposite entry, supplier ledger, recurring date advance + generate-once idempotency, mark-paid/skip, occurrences in Cash Flow Radar, runway fields and min-cash-buffer persistence.
- Docs: added `docs/KHATA_AGING_RECURRING.md`; updated `docs/ROADMAP.md`, `docs/DATA_DICTIONARY.md`, `docs/FINANCIAL_CALCULATIONS.md`, `README.md`.

## Receipt and source-document verification (Priority 6)

- Added source-document types: `SourceDocument` (status `verified` / `needs_review` / `flagged`, extracted + confirmed fields, validation issues, audit trail, file metadata/hash), `DocumentBlob` (original binary stored in a new `documentBlobs` IndexedDB store), `DocumentAuditEntry`, `DocumentValidationIssue`. Added `Expense.documentId` / `documentKind` to link a document to an existing expense without duplicating it. New stores `sourceDocuments` and `documentBlobs` (DB version 4); backup schema accepts them (optional, default empty).
- Added validation domain (`src/domain/documentVerification.ts`): file type (extension + magic bytes) and 10 MB size check; field checks (missing date/total/vendor/currency, subtotal+tax+fee≠total, line-item mismatch, negative values, duplicate reference, currency inconsistency, duplicate file by hash); `deriveStatusFromValidation`, `canMarkVerified`; filename-based suggestion helper (non-OCR, non-authoritative).
- Added `src/services/documentRepository.ts`: upload (validates + stores original blob unchanged + SHA-256 hash + duplicate detection), save extracted fields (never confirms), edit fields (re-confirmation required), set status (verified requires confirmation + required fields + no blocking errors), re-validate/review, link/unlink to an existing expense, and `postExpenseFromVerifiedDocument` (the only ledger-posting path; requires `verified`). Every action appends an audit entry.
- Added the **Document Verification** page (`src/features/ReceiptVerificationPage.tsx`) and `/documents` route/nav item: upload with type + optional expense link, document queue with status counts, original preview (image/PDF), field confirmation form, validation checklist, status buttons, link/post controls, and audit history.
- Tests: `src/tests/documents.test.ts` covers file type/size/content checks, field validation rules, status derivation and "no auto-verify", duplicate file detection, upload/edit/confirm audit trail, refusal to verify with blocking errors, linking without duplicating expenses, and ledger posting only after verification.
- Docs: added `docs/RECEIPT_VERIFICATION.md`; updated `docs/ROADMAP.md` (Priority 6 done), `docs/DATA_DICTIONARY.md`, `README.md`.

## Automated matching and courier fee variance (Priority 3 & 4)

- Added a deterministic matching engine in `src/domain/matching.ts`: matches orders ↔ courier settlement lines by exact order ID → tracking number → consignment number → settlement reference, plus amount-based **review-only** candidates with a configurable date tolerance. No AI; only unique identifier matches are auto-confirmed.
- Added review queue (ambiguous candidates), unmatched courier lines, orders missing a courier record, unmatched bank credits and unpaid courier lines.
- Extended `BankAllocation` with `matchRule`, `matchStatus`, `explanation`, `correctedFrom`, `correctionReason`, `correctedAt`.
- `settlementRepository`: added courier-line over-allocation guard, currency guard, `applyAutomaticMatches()` (persists auto-confirmed allocations + audit entries; never duplicates), `correctBankAllocation()` (requires reason; writes audit), and full audit logging (`matchAuditLog`) for auto/manual/correct/remove.
- Added configurable courier partners and effective-dated rate cards (`CourierPartner`, `CourierRateCard` types + repository CRUD + UI).
- Added courier fee & return variance (`src/domain/courierFees.ts`): expected fee from the applicable rate card (flat, weight, zone, COD flat/percent, return, fuel, remote, additional, tax); variance vs recorded actual fee, difference %, per-order explanation, summary and by-courier grouping. A missing rate card is reported as unavailable — never zero.
- Settlement Detective UI: new sections for reconciliation reports, automated matching + review queue, allocation corrections with reason + audit trail, courier fee variance report, and courier partner/rate-card management. Import mapping extended with tracking/consignment/settlement-reference and actual-fee columns; standard import templates updated.
- Database schema version bumped to 3 to add `courierPartners`, `courierRateCards`, `matchAuditLog` stores; backup schema accepts them (optional, defaulting to empty for older backups).
- Tests: added `src/tests/matching.test.ts` (exact matches by ID/tracking/consignment, unique settlement ref, combined/partial multi-credit, over-allocation prevention, unmatched, duplicate run idempotency, manual correction + audit, currency guard, rate-card fee math incl. flat/weight/zone/COD/return/surcharges/effective-date, variance summary, partner/rate-card persistence). Updated a phase-4 test to use fresh courier lines for the multi-allocation case (the new courier-line cap is stricter).
- Docs: added `docs/RECONCILIATION_RULES.md` and `docs/FINANCIAL_CALCULATIONS.md`; updated `docs/DATA_DICTIONARY.md` and `docs/ROADMAP.md`.

## Production language and documentation cleanup (Priority 1)

- Removed phase-based wording from the UI: removed "Phase N" eyebrows/badges, the sidebar phase chip, the footer "Phase 9 Command Centre" label, the topbar "Preview only" status, and the unused `PlannedModule` component and planned nav dots.
- Replaced promotional taglines ("Understand your business. Control your money. Predict your future.", "Business clarity", "in one place") with the professional description "Business finance and operations management." in the sidebar, footer, dashboard and `index.html`.
- New workspaces start **empty**: added `createEmptyBusiness()` in `src/services/salesRepository.ts` (business profile with `provenance: "manual"`) and a Dashboard onboarding form plus first-step actions (add products, add customers, import records, review cash forecast, configure courier partners/obligations).
- Sample data is now explicitly **opt-in** and clearly labelled: the Dashboard offers "Load sample business" / "Reset sample business" and shows a sample-workspace notice; the sample is never auto-loaded.
- Reworded empty states across Cash Flow Radar, Profitability Lab, FXTRACE, Command Centre and the Dashboard to point to creating a business/adding records rather than "load the Ahsan demo"; removed demo-specific copy ("Ahsan baseline", "Fictional demonstration business" on the invoice printout, "demonstration readiness index").
- Kept important warnings intact (not a bank/courier integration, not a credit score, browser-local storage, sample data is fictional).
- Documentation: rewrote `README.md`, `docs/PRODUCT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/DATA_DICTIONARY.md` and `docs/TEST_PLAN.md` to remove phase/hackathon/prototype framing; added `docs/ROADMAP.md` (priority-based) and removed `docs/PHASE_PLAN.md` and `docs/KILO_CODE_WORKFLOW.md`.
- `BusinessProfile` type now allows `provenance: 'demo' | 'manual'` and a free-form `businessType`.
- Note: receipt/document verification (statuses `verified` / `needs_review` / `flagged`) is not yet implemented; it remains in the roadmap (Priority 6). No receipt records exist yet, so none were deleted or converted.

## Business Copilot on Groq (Priority 2)

- Switched the Copilot provider from OpenRouter to **Groq** (OpenAI-compatible chat-completions) in `server/copilot-core.mjs`, `api/copilot.js`, `server/copilot.mjs`. Removed all OpenRouter references.
- Environment variables are now `GROQ_API_KEY` and `GROQ_MODEL` (server-side only; no `VITE_` prefix). The model ID is sent explicitly from `GROQ_MODEL`. `.env.example` updated; `.env.local` (gitignored) configured locally.
- Added a field-level health endpoint: `GET /api/copilot` returns `available`, `provider`, `routeDeployed`, `keyConfigured`, `modelConfigured`, `model`, `originAllowListConfigured`, `originAllowListSize` — never the key.
- Added **read-only grounded Q&A**: the frontend calculates figures via domain functions (`buildWorkspaceFacts` in `src/domain/commandCentre.ts`), builds a minimal, privacy-conscious summary (question + `{label,value}` facts + source links) and posts it to `/api/copilot`; the server validates/normalises and asks Groq to narrate only the supplied figures.
- Added `AskCopilotContext`/`CopilotHealth` types, updated `src/services/copilot.ts`, and added a **question box** to the Business Copilot in `src/features/CommandCentre.tsx` (with a connected-status line and privacy notice); added matching styles in `src/App.css`.
- Added request IDs, distinct provider-error mapping (missing key/model, invalid key, unavailable model, rate limit, outage, invalid/empty response, timeout) and sanitised structured logging.
- Extended `server/copilot-core-check.mjs` for Groq URL/model, health fields, grounded-ask payload and provider error mapping. All tests, lint and build pass.
- Live Groq smoke test: a grounded question returned the correct deterministic result; an unsupported question returned an explicit "insufficient data" answer.
- Added `docs/AI_ARCHITECTURE.md` and `docs/SECURITY.md`; updated `README.md`, `docs/ARCHITECTURE.md`, `docs/AI_RULES.md`, `docs/PRODUCTION_READINESS.md`.

## Phase 1 — Foundation (awaiting approval)

- Replaced starter-product documentation with KAROBAR IQ product and implementation guidance.
- Added permanent product, architecture, data, design, research, AI, testing, import, and phase-plan documentation.
- Added a plan-first Kilo Code workflow and copy-ready prompts for all ten gated phases.
- Added the initial responsive product preview shell.
- No financial module, import, AI provider, or persistence feature is claimed as implemented.
- `npm run lint` passed.
- `npm run build` passed.
- Vite preview is available at the local dev URL; the browser review and teammate approval remain outstanding.

## Phase 1 — Routed application shell

- Added a responsive sidebar with routes for Dashboard and all six requested modules.
- Dashboard uses an honest empty state; module pages describe intended scope and target phase and state that they are not active. No financial figures, calculations, storage, imports, AI, or integrations were added.
- Added Tailwind CSS, React Router, and Lucide React to the existing React/Vite/TypeScript project.
- Preserved existing project files and extended the current Vite plugin list with Tailwind.
- `npm run lint` passed after removing one unused import reported on the first run.
- `npm run build` passed.
- Desktop/mobile visual review and teammate approval are still pending; Phase 2 has not started.

## Phase 2 — Shared data system

- Added a TypeScript shared entity model for all planned records and the fixed Ahsan Clothing Store snapshot.
- Added IndexedDB database `karobar-iq` with a separate object store for every shared entity set.
- Added Load Demo, confirmed Reset Demo, Export Data, and validated Restore Backup controls to the Dashboard.
- Saved records persist across refresh in the same browser profile. Browser-local storage does not synchronize across devices.
- Added Zod-validated, versioned JSON backup export and restore support.
- Added Vitest tests for exact products/stock, settlement stages, IndexedDB reload, and backup round trip.
- Strengthened: shared snapshot validation now rejects missing stores, invalid currencies, unsupported backups and partial/corrupted records before data is replaced.
- Added exact demo profitability-plan and base/stress cash-flow-scenario records to the shared snapshot.
- Added Vitest coverage for duplicate demo loading and currency separation. 8 Phase 2 tests pass alongside lint and production build.
- `npm run test`, `npm run lint`, and `npm run build` pass. Browser confirmation and restore interactions still require manual team review.

## Phase 3 — Sales, Inventory, Customers and Invoices

- Added product/customer search and editing, multi-product orders, linked customer order/invoice counts and order detail summaries.
- Added manual invoice tax, issued/overdue/cancelled status controls and improved print/PDF output with payment and non-official-invoice disclaimers.
- Added traceable stock adjustments for new or edited product quantities and protected stock lifecycle transitions with source-keyed movements.
- Added 11 Phase 3 automated tests. Combined Vitest suite now contains 19 passing checks; browser print and responsive review remain manual.

## Phase 4 — Imports and Settlement Detective

- Added PapaParse and SheetJS Community Edition through one shared import service.
- Added CSV, XLSX and XLS parsing, 10 MB limits, worksheet/header/mapping preview, rejected-row reporting and duplicate detection.
- Added Settlement Detective summaries, exact demo findings, import history and manual combined-bank allocations.
- Preserved source worksheet, source row and import-batch provenance; formulas and macros are rejected and uploaded files are not sent to AI.
- Added downloadable standard CSV templates for orders, courier settlements and bank transactions.
- Automated Phase 4 coverage includes CSV, XLSX, XLS, formulas, leading-zero references, exact reconciliation totals and many-to-many allocations. The combined suite currently contains 30 passing automated checks.

## Phase 5 — Cash Flow Radar

- Added a 30-day daily cash forecast and responsive closing-balance chart using the fixed Ahsan Clothing Store obligations.
- Displays actual opening cash, expected future obligations and estimated scenario costs, upcoming receipts/payments, and PKR 25,000/negative-balance warnings.
- Added normal-versus-changed scenario comparison with expected payment date, delay, amount, and expense date/amount controls; scenario edits are not persisted.
- The baseline and default stress close at PKR 80,250 and PKR 68,250. Cash obligations are the schedule source to prevent double counting expense analysis records.
- Added 6 automated Phase 5 tests, including historical bank-credit and disputed-deduction exclusion and unpaid-certainty labeling; the user approved the implementation. Manual browser interaction/responsive review and second-teammate approval remain pending.

## Phase 6 — Profitability Lab

- Added pure multi-product contribution, mix weighting, break-even, target-profit, margin-of-safety and whole-unit mix calculations.
- Added shared-data-driven product cost/price/mix inputs, separate zero-default discount and COD/payment-fee assumptions, fixed expense and target controls, product selection and baseline-versus-what-if comparison; simulations do not overwrite saved records. Documented that a fee already included in another variable cost must not be duplicated.
- Ahsan defaults calculate weighted price PKR 3,500, variable cost PKR 2,050, contribution PKR 1,450, break-even 89.66 / 90 units, target 158.62 / 159 units, and PKR 102,000 illustrative operating profit at 160 planned units.
- Added exact mix illustrations: 90 units = 45/27/18, revenue PKR 315,000, contribution PKR 130,500 and profit PKR 500; 160 units = 80/48/32, revenue PKR 560,000, contribution PKR 232,000 and profit PKR 102,000.
- Added 10 Phase 6 automated tests. Browser interaction and responsive review remain pending; Phase 7 has not started.

## Phase 7 — Karobar Score

- Activated the Karobar Score route as an explainable Business Readiness Index, calculated from shared business records.
- Implemented five weighted components: settlement reconciliation (25%), cash reserve strength (25%), profitability (20%), receivables health (15%) and financial record completeness (15%). Per-category rules and source evidence are displayed and documented.
- Missing categories are explicitly unavailable and excluded; remaining weights renormalize proportionally. The combined index is withheld unless at least three valid categories are available. Valid measured zeroes remain distinct from missing data.
- Added strong/developing/needs-attention states, strengths and concerns, record improvement suggestions, data caveats and explicit non-credit-score disclaimer. The score is not persisted and does not change source records.
- Added eleven Phase 7 automated tests covering all five category calculations, weights, unavailable/missing records, renormalization, exact-three and below-minimum behavior, zero values, settlement allocation integrity and clear explanations. Browser interaction, responsive review and both teammate approvals remain pending.

## Phase 8 — FXTRACE

- Activated the FXTRACE route as a manual foreign-payment tracker backed by the existing shared IndexedDB records.
- Added editable USD, EUR, GBP and AED invoice records, same-currency provider fees, optional payout and PKR bank-credit details, benchmark rate/date/source, references, notes and supporting-document references.
- Added pure validated calculations for net payout, realized rate, benchmark value and benchmark-minus-actual difference using cents/paisa and two-decimal displayed rates. Missing bank credits remain unavailable rather than becoming zero.
- Added linked ePRC reference/status tracking. The fictional demo placeholder is explicit; KAROBAR IQ does not issue ePRCs or connect to banks, providers or regulators.
- Added nine Phase 8 tests for demo arithmetic, supported/invalid currencies, invalid amounts/rates, missing bank credit, shared save/edit/delete behavior, duplicate invoice numbers and currency validation.
- `npm run test`, `npm run lint` and `npm run build` pass. The production build reports a non-blocking large-chunk warning. Browser demo arithmetic and 320–1440px overflow checks passed; the user confirmed both teammate approvals. Full create/edit/save browser review was not independently confirmed in this session.

## Phase 9 — Command Centre and Business Copilot

- Upgraded the existing home Dashboard with shared-data summaries for dispatched order value, settlement reconciliation, cash forecast and upcoming events, stock warnings, profitability, Karobar Score and FXTRACE record counts. Existing data controls and module links remain in place.
- Reused the verified domain calculations; added no dashboard-specific financial records or decorative charts. Added a committed-snapshot event and focus refresh so summaries update after shared data changes.
- Added an optional server-backed Business Copilot explanation path for settlement, cash flow, profitability/break-even and readiness. User action is required; only allowlisted aggregate fields are forwarded, and AI output is labelled and never persisted.
- Added local Node API and Vercel serverless handler. The key is read from ignored `.env.local` locally or server-side Vercel settings; no key is embedded in the repository or frontend. The exposed chat key was not used and must be rotated.
- Added endpoint origin/schema/body/rate limits and explicit unavailable/provider-error states. Core business features remain usable without Copilot configuration.
- Added six focused Vitest tests and five Node endpoint tests. Dashboard values/links and 320–1440px widths were checked in the browser; both teammate approvals were confirmed by the user. The live provider is not configured, and remaining browser regression is recorded in the Phase 10 QA entry below.

## Phase 10 — Quality assurance and deployment preparation (in progress)

- Fixed responsive table containment, narrow order-form columns and cash-flow chart scrolling; the previously observed page-level horizontal overflow is cleared across the tested module routes and widths.
- Reset the settlement file input after selection so the same file can be selected again after cancelling an import preview.
- Escaped user-controlled business, customer, invoice and line-description fields in the invoice print document. The print dialog/output itself has not been verified.
- Added an accessible close control inside the mobile sidebar after testing showed the top-bar toggle is covered while the menu is open. Verified close-button, outside-click and route-change dismissal at 320px.
- Added `vercel.json` with the Vite build command, `dist` output and SPA fallback; the Vercel deployment and `/api/copilot` runtime route have not been tested on a Vercel preview.
- The final automated run passed 72 Vitest checks, five Node API checks, lint and production build. The build still reports a large JavaScript chunk advisory.
- `npm audit --omit=dev` reports one high-severity `xlsx` advisory with no fix available. Live Copilot provider configuration and unrestricted public deployment remain unverified/not recommended.
