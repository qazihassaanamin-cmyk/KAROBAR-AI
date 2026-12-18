# Architecture

## Current foundation

React + TypeScript + Vite client application. React Router provides the home Command Centre and six module routes; Tailwind CSS is available alongside the custom CSS layer, and Lucide React supplies interface icons. The client uses IndexedDB for the shared business snapshot. A small Node development API and a Vercel serverless handler provide the optional Business Copilot; neither handles financial persistence or calculations.

## Target architecture

- `src/app/`: app shell, navigation, global routes when added.
- `src/components/`: reusable interface primitives.
- `src/features/`: feature screens and UI-specific logic.
- `src/data/`: optional sample workspace seed records.
- `src/domain/`: pure business rules and calculation functions.
- `src/services/`: IndexedDB, import/export, and browser adapters.
- `src/types/`: shared domain types.
- `src/utils/`: formatting and generic helpers.
- `src/tests/`: cross-feature tests.
- `api/`: Vercel serverless API handlers; credentials remain in server environment variables.
- `server/`: local development API adapter and provider request validation.
- `docs/`: product and engineering decisions.

Folder names are a guide, not a reason to create empty scaffolding. Keep business calculations pure and testable, independent of React rendering and browser storage.

## Shared data flow

The business record is the common source for products, customers, orders, stock movements, invoices, courier settlement lines, bank transactions, allocations, receivables, expenses, FX records, and settings. Sales/orders inform inventory, settlement reconciliation, cash projections, and profitability. Courier files and bank CSVs are imported as source records, validated, reviewed, and only then committed. Manual allocations explicitly connect many-to-many settlement records. The Command Centre and score consume calculated summaries rather than maintaining duplicate financial facts.

## Data persistence

Business records are stored in local-first IndexedDB. LocalStorage is limited to preferences such as display choices. Import/export and backup/restore are explicit, validate schema/version, and avoid silently overwriting records. Browser storage is device-local and does not synchronize between people or devices. A new workspace starts empty; the optional sample workspace is loaded only on request.

## Financial representation

Use integer minor units where practical with an explicit ISO-like currency code per amount. Conversion requires a stored explicit rate, source/benchmark label and date. Dates are stored/handled consistently and displayed in the user's locale without changing the financial date. Expected/projection records remain distinct from actual received transactions. Calculations live in domain functions and are covered by deterministic unit tests.

## Import pipeline

Select file → parse CSV/XLSX → validate headers/types/currency/date → preview normalized rows and errors → user confirms → persist source records → reconcile manually/with conservative matching suggestions. Never make irreversible automatic allocations. Keep original source references and duplicate detection metadata.

## AI boundary (optional Business Copilot on Groq)

The browser calls `/api/copilot` only after a user asks a question or requests an explanation. The client calculates figures with the domain layer and builds a minimal, privacy-conscious summary: either a free-text question plus allow-listed computed facts (`mode: 'ask'`) or one of four fixed topic summaries. The endpoint validates fields, drops unknown properties, and forwards the request to **Groq** (OpenAI-compatible chat-completions) using the server-side `GROQ_API_KEY` and an explicit `GROQ_MODEL`. No customer fields, notes, raw files, statements, or credential values enter the model context. Responses are labelled AI-generated and are never persisted or used to update records. The model is instructed not to recalculate or invent financial facts; verified domain outputs remain authoritative. `GET /api/copilot` returns a field-level health object without ever returning the key. See [`docs/AI_ARCHITECTURE.md`](AI_ARCHITECTURE.md).

Local development runs `server/copilot.mjs` on loopback and Vite proxies `/api` to it. It reads `GROQ_API_KEY` and `GROQ_MODEL` from the ignored `.env.local`; the key is not a Vite variable and is never returned to the browser. Vercel deploys `api/copilot.js` as a serverless function and reads the same server-only variables. The endpoint requires an allowed `Origin`, limits the request body and response length, applies a best-effort per-process request limit, and returns sanitised errors with a `requestId`. A public deployment should also use Vercel access controls or add authenticated user-level rate limiting before broad release; the app currently has no user authentication.

The root `vercel.json` configures `npm run build`, Vite's `dist` output, and an SPA fallback for client-side routes. Vercel gives project files and functions precedence over rewrite rules, so `/api/copilot` remains the serverless handler. This configuration has not been verified by a Vercel deployment.

If no key, allowed origin, server, or provider is available, Copilot reports that state and all non-AI features continue to work. A user must explicitly click Explain; no financial summaries are sent automatically.

## Quality boundaries

Feature UI does not own calculations. Services handle persistence and parsing; domain functions handle financial rules. UI labels provenance and uncertainty. All buttons and forms must have meaningful behavior; deferred modules must be clearly marked rather than represented as working features.

## Data architecture

The browser database is named `karobar-iq`. A separate IndexedDB object store exists for each shared entity set in DATA_DICTIONARY.md. `src/types/data.ts` defines TypeScript record shapes and `src/data/demoData.ts` creates the optional Ahsan Clothing Store sample snapshot. `src/services/database.ts` owns database opening, store creation, transaction-based full replacement, and reads; UI code does not open IndexedDB directly.

`replaceAllBusinessData` clears and re-seeds all stores in one read/write transaction. Creating an empty business (`createEmptyBusiness`) and the optional sample load/reset replace the shared snapshot consistently rather than retaining duplicate module-specific records. `src/services/backup.ts` validates JSON backups with Zod, exports the full shared snapshot, and restores it after explicit user confirmation.

IndexedDB records persist across page refreshes and browser sessions on the same browser/profile, but do not synchronize across devices. The backup format is versioned. An export must include all store names and one business profile. A restore replaces all stores only after validation and confirmation.

Every IndexedDB read is validated against the shared snapshot Zod schema before React receives it. Missing stores, invalid currency fields or malformed keyed records show an error and do not trigger silent deletion or replacement.

## Sales and inventory architecture

`src/features/SalesInventoryPage.tsx` provides the product, customer, order and invoice UI. `src/services/salesRepository.ts` is the reusable mutation service; it reads and replaces the shared snapshot through the existing data service and never keeps a separate sales-only database. `src/domain/sales.ts` provides shared totals and safe-delete helpers.

Stock changes use idempotent `sourceKey` values. Confirmed orders reserve quantities; dispatch first releases the matching reservation and reduces physical stock exactly once; pre-dispatch cancellation releases reservations; sellable returns restore physical stock; damaged returns create evidence without restoring sellable stock. Invoice generation copies order lines but does not alter stock or payment status. Payment records are separate customer payment evidence.

`src/services/salesRepository.ts` is the only mutation layer for products, customers, orders, stock movements, invoices and payments. The UI reads shared IndexedDB snapshots and calls repository operations; it does not directly mutate or maintain separate sales copies. Source-keyed stock movements make reservation, dispatch and cancellation idempotent. Invoice creation creates invoice/line records only and never changes stock or paid amount. Manual payments append `PaymentRecord` entries and update invoice paid/status totals; issuing a paid status from the UI without payment creates an explicit payment record for the remaining balance.

## Parent catalogue and purchasing architecture

The existing `Product` remains the parent/legacy-compatible summary record; each sellable SKU is a `ProductVariant`. SKU is unique within the business after normalization. Barcode is a separate optional identifier: duplicate barcodes are reported for review rather than silently treated as unique. Variant attributes, prices, costs, weight, reorder point and activity are stored per variant. `StockBalance` is the quantity source by variant and location; repository operations update variant and parent summary totals from those balances. Catalogue edits, stock adjustments and purchase operations use shared snapshot repositories rather than a second inventory database.

IndexedDB schema version 8 includes the Workstream C catalogue and purchasing stores plus an internal `migrationBackups` store. On every existing-database version upgrade, the version-change transaction snapshots all business stores as they existed before migration, keyed by source and target schema versions. The backup and schema/data changes commit atomically; if validation or migration fails, the transaction aborts and leaves the original database version and records intact. The internal backup store is not part of `STORE_NAMES`, so normal business-data replacement does not erase it. Upgrades validate a complete snapshot, deterministically create a default variant/location/balance for legacy one-SKU products, backfill order, invoice, movement and cost-history links, and write the result in the same version-change transaction. Legacy JSON backup restores use the idempotent data migration; no store is wiped to perform a schema upgrade.

Purchase orders increase incoming quantity only. A source-keyed goods receipt posts received good units to on-hand once, records damaged units in quarantine, updates moving weighted-average cost, and preserves a cost-history entry. Supplier bills linked to receipts create payables only and cannot post receipt stock a second time. Supplier payments are separate payment records allocated against bills. Purchase returns reduce location stock and can add a supplier credit note. Freight, customs, insurance, handling and other PKR landed costs are allocated to receipt lines by value, quantity, weight or explicit manual shares; these allocations update variant cost/history without creating another receipt. Current purchase entry is PKR-only. Catalogue UI supports parent metadata editing, exact barcode lookup, duplicate SKU/barcode reporting, label printing, and previewed CSV bulk edits to existing variants by SKU; bulk product creation/import and outgoing foreign-supplier payment integration are not implemented.

## Import and reconciliation architecture

PapaParse handles CSV matrices and SheetJS Community Edition handles `.xlsx` and `.xls` workbooks. `src/services/importService.ts` owns format, size, content, worksheet, formula/macro, header and mapping helpers. `src/services/settlementRepository.ts` is the write boundary for courier, bank and manual-allocation records. Import confirmation writes accepted records, an import batch and source references in the shared IndexedDB snapshot. Formula-bearing worksheets and macro workbooks are rejected before confirmation. Files are not sent to AI or external services.

## Profitability architecture

`src/domain/profitability.ts` contains pure contribution, normalized sales-mix, break-even, target-profit, margin-of-safety and whole-mix calculations. The screen in `src/features/ProfitabilityLabPage.tsx` reads shared product costs, fixed-expense records and any saved plan, then holds all user edits as local what-if state. Fee and discount assumptions are explicit scenario-only per-unit inputs, initialized to zero until entered. Effective price is list price less discount; variable costs add purchase, packaging, delivery, payment fee and other costs once. The UI warns not to enter a COD fee again if it is already included under Other variable. Simulated values are never written to IndexedDB. Equivalent units remain theoretical; whole-unit requirements round upward, and exact mix examples use a largest-remainder allocation. Break-even revenue is rounded to PKR paisa. A non-positive weighted contribution or invalid input suppresses break-even and target-unit claims.

## Cash-flow architecture

`src/domain/cashFlow.ts` builds a pure daily forecast from the shared snapshot. The `opening-cash` received obligation is the actual opening balance; outstanding `FinancialObligation` records are the scheduled future cash movements. Financial obligations are authoritative for this forecast because the separate `Expense` records support expense/profitability analysis and can describe the same payable; adding both would double-count costs. Historical bank credits and settlement discrepancies are not forecast as future receipts. Scenario overrides change an expected receivable's date, delay and amount and can add an estimated expense without mutating persisted data. The page renders baseline-versus-scenario daily closing cash, upcoming cash events and a PKR 25,000 low-balance threshold, with negative cash identified separately.

## Readiness-score architecture

`src/domain/readinessScore.ts` calculates the five documented 0–100 indicators as a pure function of the shared `SharedBusinessData` snapshot. It records category availability separately from score value (so a valid zero is distinct from missing data), requires three valid categories for an overall index, and redistributes original weights over only available categories. The score is not persisted. `src/features/KarobarScorePage.tsx` shows category weights, applied weights, formulas in plain language, record evidence, unavailable reasons, improvement suggestions and the non-credit-score disclaimer. Per-category formulas, inputs and limitations are specified in DATA_DICTIONARY.md and tested under `src/tests/phase7.test.ts`.

## FXTRACE architecture

`src/domain/fxtrace.ts` contains pure FX validation and calculations. It accepts only the supported foreign invoice currencies USD, EUR, GBP and AED; all have two decimal minor units. Provider fees are recorded in the invoice currency. Rates are stored as integer PKR paisa per one foreign-currency unit. Net payout is gross less fee; realized rate, benchmark value and benchmark-minus-actual difference are calculated only from the corresponding recorded values and rounded to the nearest minor unit.

`src/services/fxRepository.ts` saves and removes invoices, payouts and manual ePRC register entries within the existing `SharedBusinessData` snapshot and IndexedDB stores. No FX-specific database or invented financial inputs are introduced. A missing bank credit remains absent and results in unavailable realized-rate and difference values. Supporting-document references and notes are stored with the shared invoice record; any ePRC status/reference is user-maintained and is never represented as officially issued.

`src/features/FXTracePage.tsx` provides the manual payment journey, live calculation preview, missing-data labels and create/edit/delete controls. It displays gross, fee, net payout, bank credit, user-provided benchmark, references and documentation status. The route makes no external banking, provider or regulatory calls. Currency and record validation are covered by the Phase 8 domain/repository tests; the shared backup schema allows the four supported FX currencies while retaining the narrower currency rules for other business records.

## Command Centre and Copilot

`src/domain/commandCentre.ts` composes dashboard summaries from the shared snapshot and existing settlement, cash-flow, profitability and readiness domain functions. Dispatched order totals, reorder-threshold stock warnings, scheduled forecast events and FXTRACE invoice/payout counts are derived from saved records. Summary links return users to the module that owns the underlying data. No dashboard-specific financial values or chart data are stored.

`replaceAllBusinessData` emits a same-tab update event only after a successful IndexedDB transaction. The home Dashboard also reloads on browser focus, so module mutations and re-entry display a current snapshot. The event is not used as a financial persistence boundary.

The Copilot sends only allow-listed computed fields: either a grounded question plus `{label, value}` facts, or the selected topic's fixed numeric fields/component statuses. The server filters those fields again and sends the minimal JSON summary with a constrained prompt to Groq. The credential is read only by the server runtime from `.env.local` locally or Vercel server environment variables after deployment; `.env.local` is ignored and `.env.example` contains placeholders only. Provider availability or model output cannot block or change financial features.
