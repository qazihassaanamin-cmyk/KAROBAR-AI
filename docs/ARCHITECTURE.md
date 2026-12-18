# Architecture

## Current foundation (Phase 1)

React + TypeScript + Vite client application. React Router provides Dashboard and six module routes; Tailwind CSS is available alongside the small custom CSS layer, and Lucide React supplies interface icons. Phase 1 establishes documentation and a responsive navigation/page shell only. Module routes contain honest planned-scope states. No module calculations, persistence, real integrations, or backend are implied by this preview.

## Target architecture by phase

- `src/app/`: app shell, navigation, global routes when added.
- `src/components/`: reusable interface primitives.
- `src/features/`: feature screens and UI-specific logic.
- `src/data/`: fixed demonstration seed records (introduced Phase 2).
- `src/domain/`: pure business rules and calculation functions.
- `src/services/`: IndexedDB, import/export, and browser adapters.
- `src/types/`: shared domain types.
- `src/utils/`: formatting and generic helpers.
- `src/tests/`: cross-feature tests.
- `docs/`: product and engineering decisions.

Folder names are a guide, not a reason to create empty scaffolding. Keep business calculations pure and testable, independent of React rendering and browser storage.

## Shared data flow

The business record is the common source for products, customers, orders, stock movements, invoices, courier settlement lines, bank transactions, allocations, receivables, expenses, FX records, and settings. Sales/orders inform inventory, settlement reconciliation, cash projections, and profitability. Courier files and bank CSVs are imported as source records, validated, reviewed, and only then committed. Manual allocations explicitly connect many-to-many settlement records. The Command Centre and score consume calculated summaries rather than maintaining duplicate financial facts.

## Data persistence

Target is local-first IndexedDB for business records. LocalStorage is limited to preferences such as display choices. Import/export and backup/restore must be explicit, validate schema/version, and avoid silently overwriting records. Browser storage is device-local and does not synchronize between people or devices. Phase 2 will define and implement storage and fixed demo seeding.

## Financial representation

Use integer minor units where practical with an explicit ISO-like currency code per amount. Conversion requires a stored explicit rate, source/benchmark label and date. Dates are stored/handled consistently and displayed in the user's locale without changing the financial date. Expected/projection records remain distinct from actual received transactions. Calculations live in domain functions and are covered by deterministic unit tests.

## Import pipeline (future Phase 4)

Select file → parse CSV/XLSX → validate headers/types/currency/date → preview normalized rows and errors → user confirms → persist source records → reconcile manually/with conservative matching suggestions. Never make irreversible automatic allocations. Keep original source references and duplicate detection metadata.

## AI boundary (optional Phase 9)

A provider adapter may be added behind a service boundary. It receives only the minimum aggregated, anonymized context needed for a user question. Verified domain outputs are passed in; model output never writes financial truth or executes transactions. Core app behavior is independent of provider availability; no API secrets in browser code.

## Quality boundaries

Feature UI does not own calculations. Services handle persistence and parsing; domain functions handle financial rules. UI labels provenance and uncertainty. All buttons and forms must have meaningful behavior; deferred modules must be clearly marked rather than represented as working features.

## Implemented Phase 2 data architecture

The browser database is named `karobar-iq`, with schema version 1. A separate IndexedDB object store exists for each shared entity set in DATA_DICTIONARY.md. `src/types/data.ts` defines TypeScript record shapes and `src/data/demoData.ts` creates the fixed Ahsan Clothing Store snapshot. `src/services/database.ts` owns database opening, store creation, transaction-based full replacement, and reads; UI code does not open IndexedDB directly.

`replaceAllBusinessData` clears and re-seeds all stores in one read/write transaction. Load Demo and Reset Demo therefore replace the shared snapshot consistently rather than retaining duplicate module-specific records. `src/services/backup.ts` validates JSON backups with Zod, exports the full shared snapshot, and restores it after explicit user confirmation.

IndexedDB records persist across page refreshes and browser sessions on the same browser/profile, but do not synchronize across devices. The backup format is versioned. An export must include all store names and one business profile. A restore replaces all stores only after validation and confirmation.

Every IndexedDB read is validated against the shared snapshot Zod schema before React receives it. Missing stores, invalid currency fields or malformed keyed records show an error and do not trigger silent deletion or replacement.

## Phase 3 implementation

`src/features/SalesInventoryPage.tsx` provides the product, customer, order and invoice UI. `src/services/salesRepository.ts` is the reusable mutation service; it reads and replaces the shared snapshot through the existing data service and never keeps a separate sales-only database. `src/domain/sales.ts` provides shared totals and safe-delete helpers.

Stock changes use idempotent `sourceKey` values. Confirmed orders reserve quantities; dispatch first releases the matching reservation and reduces physical stock exactly once; pre-dispatch cancellation releases reservations; sellable returns restore physical stock; damaged returns create evidence without restoring sellable stock. Invoice generation copies order lines but does not alter stock or payment status. Payment records are separate customer payment evidence.

## Phase 3 sales architecture

`src/services/salesRepository.ts` is the only Phase 3 mutation layer for products, customers, orders, stock movements, invoices and payments. The UI reads shared IndexedDB snapshots and calls repository operations; it does not directly mutate or maintain separate sales copies. Source-keyed stock movements make reservation, dispatch and cancellation idempotent. Invoice creation creates invoice/line records only and never changes stock or paid amount. Manual payments append `PaymentRecord` entries and update invoice paid/status totals; issuing a paid status from the UI without payment creates an explicit payment record for the remaining balance.

## Implemented Phase 4 import architecture

PapaParse handles CSV matrices and SheetJS Community Edition handles `.xlsx` and `.xls` workbooks. `src/services/importService.ts` owns format, size, content, worksheet, formula/macro, header and mapping helpers. `src/services/settlementRepository.ts` is the write boundary for courier, bank and manual-allocation records. Import confirmation writes accepted records, an import batch and source references in the shared IndexedDB snapshot. Formula-bearing worksheets and macro workbooks are rejected before confirmation. Files are not sent to AI or external services.

## Implemented Phase 6 profitability architecture

`src/domain/profitability.ts` contains pure contribution, normalized sales-mix, break-even, target-profit, margin-of-safety and whole-mix calculations. The screen in `src/features/ProfitabilityLabPage.tsx` reads shared product costs, fixed-expense records and the saved demo plan, then holds all user edits as local what-if state. Fee and discount assumptions are explicit scenario-only per-unit inputs, initialized to zero because the fixed demo does not specify separate amounts. Effective price is list price less discount; variable costs add purchase, packaging, delivery, payment fee and other costs once. The UI warns not to enter a COD fee again if it is already included under Other variable. Simulated values are never written to IndexedDB. Equivalent units remain theoretical; whole-unit requirements round upward, and exact mix examples use a largest-remainder allocation. Break-even revenue is rounded to PKR paisa. A non-positive weighted contribution or invalid input suppresses break-even and target-unit claims.

## Implemented Phase 5 cash-flow architecture

`src/domain/cashFlow.ts` builds a pure daily forecast from the shared snapshot. The `opening-cash` received obligation is the actual opening balance; outstanding `FinancialObligation` records are the scheduled future cash movements. Financial obligations are authoritative for this forecast because the separate `Expense` records support expense/profitability analysis and can describe the same payable; adding both would double-count costs. Historical bank credits and settlement discrepancies are not forecast as future receipts. Scenario overrides change an expected receivable's date, delay and amount and can add an estimated expense without mutating persisted data. The page renders baseline-versus-scenario daily closing cash, upcoming cash events and a PKR 25,000 low-balance threshold, with negative cash identified separately.

## Implemented Phase 7 readiness-score architecture

`src/domain/readinessScore.ts` calculates the five documented 0–100 indicators as a pure function of the shared `SharedBusinessData` snapshot. It records category availability separately from score value (so a valid zero is distinct from missing data), requires three valid categories for an overall index, and redistributes original weights over only available categories. The score is not persisted. `src/features/KarobarScorePage.tsx` shows category weights, applied weights, formulas in plain language, record evidence, unavailable reasons, improvement suggestions and the non-credit-score disclaimer. Per-category formulas, inputs and limitations are specified in DATA_DICTIONARY.md and tested under `src/tests/phase7.test.ts`.
