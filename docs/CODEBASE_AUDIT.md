# Current product excellence update

The older Workstream A snapshot below is historical: the current source uses IndexedDB schema version **11**, including variants, stock locations, purchasing, POS, returns and Analytics. See [Product excellence update](PRODUCT_EXCELLENCE_UPDATE.md) for this branch’s verified repairs and current limitations. Do not treat the original schema-v6 or missing-module claims as current.

---

# Current Workstream A Audit — Verified Repository State

This section supersedes conflicting older findings retained below. It reflects the current working tree inspected for the Retail Commerce master specification. The working tree was already dirty before this audit; no application or documentation files were changed to produce the initial audit. The existing Git remote remains `https://github.com/qazihassaanamin-cmyk/KAROBAR-AI.git`.

## Current implementation findings

| Area | Verified status |
|---|---|
| Application and persistence | React, TypeScript and Vite application. Shared business records use IndexedDB through [`src/services/database.ts`](../src/services/database.ts); current database version is 6. The current schema includes products, orders, stock movements, invoices/payments, settlement records, cash-flow records, FX records, documents, suppliers/bills, allocations, recurring obligations and exports-related source data. New workspaces are empty; sample data is opt-in. |
| Catalogue and sales | A `Product` is currently one stock-bearing SKU with price, costs and stock fields. The app supports customers, COD orders, order items, stock reservation/dispatch/cancellation/return movements, invoices and manual payment records. It does not yet model parent products and child variants, barcodes, locations, POS shifts, split tenders or multiple sales channels. |
| Purchasing and inventory | Supplier records, supplier bills, Khata and recurring obligations exist. There are no purchase orders, goods-received notes, partial purchase receipts, purchase-return workflow or PO-to-bill matching. Current inventory is product-level, not variant-by-location. |
| Reconciliation | Deterministic order/courier/bank matching, review candidates, allocation guards, correction audit, courier partners/rate cards and fee variance are present in the domain, repository and UI. See [`src/domain/matching.ts`](../src/domain/matching.ts) and [`docs/RECONCILIATION_RULES.md`](RECONCILIATION_RULES.md). |
| Financial modules | Cash Flow Radar, recurring obligations/runway, customer and supplier Khata/aging, Profitability Lab/SKU economics, Karobar Score and FXTRACE are implemented against shared data. FX supports fee breakdown and partial/pooled payout data. These are existing capabilities to extend, not replace. |
| Documents and exports | Document attachment/review with human confirmation and audit is present. CSV/XLSX report exports and JSON backup/restore are present; [`src/tests/exports.test.ts`](../src/tests/exports.test.ts) exercises report output, filters, formula-injection handling and read-only behavior. |
| Dashboard and analytics | The home view is the Command Centre and summarizes existing shared financial/operational records. It is not yet a full retail Shop Overview: no date/channel-filtered sales analytics, product/category/channel charts, RFM customer segmentation or ABC/XYZ product segmentation were found. |
| Copilot and deployment | Copilot uses the server-side Groq variables `GROQ_API_KEY` and `GROQ_MODEL`, with `/api/copilot` in [`api/copilot.js`](../api/copilot.js). `.env.example` contains placeholders only. The Vercel build/output/SPA fallback configuration exists in [`vercel.json`](../vercel.json). No deployed Vercel smoke test was performed for this audit. |
| Retail expansion gaps | Parent/variant catalogue, per-location stock, purchase receiving, POS/cash drawer, unified channel workflows, returns/refunds/exchanges tied to posted sales, segmentation, and the broader shop analytics experience remain missing or incomplete. |

## Schema and data-preservation risks

- The IndexedDB schema is at version 6 and currently has 35 shared object stores. Its upgrade handler creates missing stores; it does not transform existing product or transaction records. See [`src/services/database.ts`](../src/services/database.ts) and [`src/types/data.ts`](../src/types/data.ts).
- `OrderItem.productId` and `StockMovement.productId` refer to current product IDs. A parent/variant migration must preserve those references (or provide a complete, validated mapping), prices/costs, stock balances, reorder thresholds, backups and historical report results.
- Inventory balances should continue to be derived or reconciled from movements under an explicit migration rule. Do not silently drop, duplicate or re-key existing movements.
- The backup schema's general `currencyRecordArray` currently accepts only `PKR` and `USD`, while `PaymentRecord.currency` supports `EUR`, `GBP` and `AED` as well. This mismatch can reject otherwise valid shared records during backup validation and remains unresolved.
- Per-courier-line and bank-transaction allocation caps plus currency matching are present in `settlementRepository`; these previously reported integrity gaps are no longer current findings.
- `replaceAllBusinessData` rewrites the complete snapshot for each mutation. Concurrent writers can still create a lost-update risk; new multi-record posting workflows need carefully scoped transactions/idempotency and tests.
- Keep existing sample records explicitly fictional and never seed them into a newly created customer workspace.

## Verification run on the current working tree

| Command | Result |
|---|---|
| `npm run lint` | **Failed.** ESLint reports unused `today` at `src/features/ExportsPage.tsx:14`. |
| `npm run test` | **Failed:** 145 tests passed and 1 failed. `src/tests/documents.test.ts` calls `suggestFieldsFromFileName`, which is not a function in the current `src/domain/documentVerification.ts`. The npm script stopped at Vitest, so its chained Node tests did not run as part of this command. |
| `node --test server/copilot-core-check.mjs` | **Passed:** 8 tests. |
| `npm run build` | **Failed** during `tsc -b`: unused `today` in `ExportsPage.tsx`, plus missing `suggestFieldsFromFileName` exports imported by `ReceiptVerificationPage.tsx` and `documents.test.ts`. Vite bundling was not reached. |

These failures involve files that were already modified in the worktree. They are recorded as current blockers, not changed as part of this documentation workstream.

## Documentation status

The current source was compared with the supplied Retail Commerce specification and existing product/technical docs. Older statements in the historical audit below describe an earlier repository snapshot (for example, claims that reconciliation matching, receipts, Khata, exports or Groq are absent). They are retained for history only and must not be used as the current implementation baseline. The current product scope and target model are captured in [`RETAIL_PRODUCT_SPEC.md`](RETAIL_PRODUCT_SPEC.md), [`SHOP_DATA_MODEL.md`](SHOP_DATA_MODEL.md), [`END_TO_END_FLOWS.md`](END_TO_END_FLOWS.md), [`AI_PRODUCT_SPEC.md`](AI_PRODUCT_SPEC.md), and [`UX_REDESIGN_SPEC.md`](UX_REDESIGN_SPEC.md).

---

## Historical audit snapshot (superseded)

# KAROBAR IQ — Codebase Audit

**Audit date:** 2026-12-18
**Audited commit:** `4affbf5` (git log: `4affbf5 Add OpenRouter API integration`)
**Repository remote (unchanged):** `origin → https://github.com/qazihassaanamin-cmyk/KAROBAR-AI.git`
**Purpose:** Compare the _actual_ implementation in this repository against the supplied production-upgrade specification, before any code is changed.

> This audit classifies each module by what it really does today — never by whether a page or button exists. Classifications used:
> **Working and tested** · **Present but not fully tested** · **Partially implemented** · **Broken** · **Missing** · **Has a data-integrity risk** · **Has a security risk**

---

## 1. Executive summary

KAROBAR IQ today is a **browser-local, single-user prototype** (React 19 + TypeScript + Vite + IndexedDB) that implements a **fixed fictional demo business** ("Ahsan Clothing Store") across six modules plus a small optional AI explanation endpoint. The engineering foundation is genuinely solid: pure domain functions, Zod-validated persistence and backups, strong unit tests, and an unusually careful AI-privacy design. However, the application is **not yet the connected production finance platform described in the upgrade specification**:

1. **The workspace is not empty-by-default.** The only way to obtain a business profile is to load the fixed demo dataset (`createDemoBusinessData`), which seeds fictional transactions into the same IndexedDB stores a real customer would use. There is no "create business profile", no onboarding, and no way to enter a real business from scratch. This is the single most important gap relative to the spec.
2. **The Business Copilot is not a grounded natural-language Q&A assistant.** It is a **fixed four-button "Explain" feature** that sends one of four pre-aggregated topic summaries to **OpenRouter** (`openai/gpt-4o-mini`), not Groq. There is no free-text question input, no retrieval of arbitrary workspace data, no source-record citations, and no Groq integration.
3. **Reconciliation is manual allocation only.** There is no deterministic matching engine that compares orders → courier records → settlements → bank credits and explains matches. Users manually pick a bank transaction and a courier line.
4. **No cloud, auth, or multi-user layer.** Everything lives in one browser's IndexedDB. There are no accounts, workspaces, roles, RLS, backups beyond a manual JSON download, or cross-device sync.
5. **Several required advanced modules are entirely missing** (courier fee variance & rate cards, receipt/document verification workflow, customer/supplier Khata aging, recurring bills & runway alerts beyond a fixed 30-day scenario, SKU landed-cost economics, advanced FXTRACE fee/spread rollups, and CSV/XLSX exports).
6. **Outdated development wording is pervasive** in user-facing UI ("Phase 3 active", "PHASE 9 · CONNECTED OVERVIEW", "Load the Ahsan Clothing Store demo", "Preview only") and in documentation (`PHASE_PLAN.md`, phase-gated `TEST_PLAN.md`, README "prototype/hackathon" references).

### 1.1 Tooling status (actually run)

| Check                  | Command                | Result                                                                                                                                            |
| ---------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependencies installed | `npm ls --depth=0`     | ✅ installed (see versions below)                                                                                                                 |
| Unit tests             | `npm run test`         | ✅ **72 Vitest passed (8 files) + 5 Node Copilot checks passed**                                                                                  |
| Lint                   | `npm run lint`         | ✅ passed, no errors                                                                                                                              |
| Production build       | `npm run build`        | ✅ passed (`dist/` generated). ⚠️ warning: main JS chunk **868.49 kB** (269.82 kB gzip) exceeds 500 kB.                                           |
| Dependency audit       | `npm audit --omit=dev` | ⚠️ **1 high-severity advisory: `xlsx@0.18.5`** — Prototype Pollution (GHSA-4r6h-8v6p-xvw6) and ReDoS (GHSA-5pgg-2g8v-p4x9). **No fix available.** |

**Key dependency versions:** react 19.3.1, react-router-dom 7.18.8, vite 8.4.4, typescript 6.0.3, vitest 5.1.2, idb 8.0.4, zod 4.6.7, papaparse 5.7.2, xlsx 0.18.5, lucide-react 1.94.0, dotenv 18.0.10, concurrently 10.1.0, fake-indexeddb 6.2.9.

**Git remote:** not modified during this audit.

---

## 2. Repository inventory (what exists)

- **Entry / shell:** `index.html`, `src/main.tsx`, `src/App.tsx` (router + sidebar + Dashboard + "planned module" placeholders).
- **Feature pages (`src/features/`):** `CommandCentre.tsx`, `SalesInventoryPage.tsx`, `SettlementDetectivePage.tsx`, `CashFlowRadarPage.tsx`, `ProfitabilityLabPage.tsx`, `KarobarScorePage.tsx`, `FXTracePage.tsx`.
- **Domain (`src/domain/`):** `sales.ts`, `settlement.ts`, `cashFlow.ts`, `profitability.ts`, `readinessScore.ts`, `fxtrace.ts`, `commandCentre.ts`.
- **Services (`src/services/`):** `database.ts` (IndexedDB), `backup.ts` (Zod backup), `salesRepository.ts`, `settlementRepository.ts`, `importService.ts`, `fxRepository.ts`, `copilot.ts`.
- **Data / types:** `src/types/data.ts`, `src/data/demoData.ts`.
- **API / server:** `api/copilot.js` (Vercel function), `server/copilot.mjs` (local dev), `server/copilot-core.mjs` (shared handler), `server/copilot-core-check.mjs` (Node tests).
- **Config:** `vercel.json`, `vite.config.ts`, `tsconfig*.json`, `eslint.config.js`, `.env.example`, `.env.local` (ignored), `.gitignore`.
- **Tests (`src/tests/`):** `phase2…phase9.test.ts` (72 tests).
- **Docs (`docs/`):** `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `DATA_DICTIONARY.md`, `DESIGN_SYSTEM.md`, `DESIGN_RESEARCH.md`, `AI_RULES.md`, `IMPORT_FORMATS.md`, `TEST_PLAN.md`, `PHASE_PLAN.md`, `KILO_CODE_WORKFLOW.md`, `CHANGELOG.md`.
- **Notable non-product files:** `.andromity/crons.json` (local automation config, disabled), `src/assets/*`, `public/*`.

---

## 3. Routes, navigation and the Dashboard shell

| Item                                   | Reality                                                                                                                                                                   | Classification                                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Routes in `src/App.tsx`                | `/`, `/settlements`, `/cash-flow`, `/karobar-score`, `/fxtrace`, `/profitability`, `/sales-inventory`, plus `*` → 404 (`PageNotFound`).                                   | **Working and tested** (routes render; no route-level tests)                                                                             |
| `PlannedModule` component              | Present but **unused** — every route in `modules[]` now maps to a real page. Dead code.                                                                                   | **Present but not fully tested** (dead)                                                                                                  |
| Navigation                             | Sidebar `NavLink`s to Dashboard + 6 modules; mobile drawer with backdrop. `nav-planned-dot` condition is always false now (all modules are real).                         | **Partially implemented** (dead planned-dot logic)                                                                                       |
| Dashboard (`Dashboard()` in `App.tsx`) | Loads shared data, shows business name + record counts, embeds `<CommandCentre />`, and offers **Load Demo / Reset Demo / Export Data / Restore Backup**.                 | **Partially implemented** — no onboarding, no create-business, no import-existing-data/opening-balance/currency/courier/obligation setup |
| Empty-state copy                       | Dashboard says "Load the fixed fictional demo to create Ahsan Clothing Store…". Cash Flow and Profitability empty states say "Load the Ahsan Clothing Store demo".        | **Has outdated wording / product mismatch**                                                                                              |
| User-facing phase language             | "Phase 3 active", "Phase 9 Command Centre" badge, "PHASE 10 FINAL QA" chip, "PHASE 5 · 30-DAY PLANNING" eyebrows, footer "Phase 9 Command Centre", "Preview only" status. | **Has outdated wording** (must be removed per spec §2)                                                                                   |
| Footer tagline                         | "Understand your business. Control your money. Predict your future." appears in footer and `index.html` description.                                                      | **Has outdated promotional wording**                                                                                                     |
| `index.html` `<title>`                 | "KAROBAR IQ — Business clarity, in one place".                                                                                                                            | **Has outdated wording**                                                                                                                 |

---

## 4. Storage, data models and financial data integrity

### 4.1 IndexedDB layer (`src/services/database.ts`)

- Database `karobar-iq`, **version 2**, one object store per `STORE_NAMES` entry (24 stores).
- `replaceAllBusinessData()` validates then **clears every store and re-writes everything** in one readwrite transaction; dispatches `BUSINESS_DATA_UPDATED_EVENT`.
- `getAllBusinessData()` reads all stores and re-validates with Zod on every read.
- `isBusinessDataEmpty()` only checks whether `businessProfiles` is empty.

| Area                                | Finding                                                                                                                                                                                                                                                                                            | Classification                         |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Persistence                         | Works in-browser; verified by `phase2/phase3/phase4/phase8/phase9` tests using `fake-indexeddb`.                                                                                                                                                                                                   | **Working and tested**                 |
| Whole-snapshot mutation             | Every repository read‑modify‑writes the **entire** dataset (clear-all + put-all). Any two concurrent writers (two tabs, or a user action during a long read) can lose updates. It also validates/rewrites every store on every tiny edit.                                                          | **Has a data-integrity risk**          |
| Schema validation                   | `sharedDataSchema` uses `z.object({...}).strict()` with `.passthrough()` on record arrays.                                                                                                                                                                                                         | **Working and tested**                 |
| `currencyRecordArray` currency enum | Restricted to `z.enum(['PKR', 'USD'])` — but `PaymentRecord`, `ExportInvoice` etc. legitimately use EUR/GBP/AED elsewhere; a payment/record with another currency would fail validation. (FX invoices use a separate schema that allows AED/EUR/GBP, so cross-entity currencies are inconsistent.) | **Has a data-integrity risk** (latent) |
| Single-profile invariant            | `validateSharedBusinessData` throws if `businessProfiles.length > 1` or >1 in certain paths. No multi-workspace support.                                                                                                                                                                           | **Missing** (by design today)          |
| No schema migration                 | `DATABASE_VERSION = 2`; upgrade callback only creates missing stores, nothing else.                                                                                                                                                                                                                | **Partially implemented**              |
| No attachments store                | There is an `evidenceDocuments` store (metadata only) but **no binary/blob store**, no receipt upload.                                                                                                                                                                                             | **Missing**                            |

### 4.2 Demo seed contaminating the "empty" workspace

- `createDemoBusinessData()` (`src/data/demoData.ts`) creates the Ahsan Clothing Store: 3 products, 3 dispatched orders, courier lines, bank credits, allocations, expenses, obligations, FX invoice/payout, reconciliation issues, profitability plan, cash-flow scenarios.
- The Dashboard "Load Demo" button is the **only** path that creates `businessProfiles`. New users therefore either see an empty app with no way to create their own business, or load fictional transactions into genuine customer stores.
- | **Has a data-integrity risk / product mismatch** (spec §2: "A new production workspace must start empty… Do not load the Ahsan Clothing Store dataset into a real customer's account automatically.") |

### 4.3 Entity model vs required financial-record fields (spec §7)

`src/types/data.ts` entities lack some required production fields:

| Required                                 | Present?         | Evidence                                                                                                                                                                                                           |
| ---------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unique ID                                | ✅               | every entity has `id`                                                                                                                                                                                              |
| Workspace/business ID                    | ❌               | no `workspaceId`/`businessId` on any entity (single implicit profile)                                                                                                                                              |
| Currency                                 | ✅ (mostly)      | `currency` on amounts; some records typed literal `'PKR'`                                                                                                                                                          |
| Amount                                   | ✅ (minor units) | `*Minor` integer fields                                                                                                                                                                                            |
| Record date + created/updated timestamps | ⚠️ partial       | Products have `updatedAt`; Orders/Invoices/Customers have created/updated; **many records (bank transactions, courier lines, allocations, issues, obligations, expenses, FX, PRC, evidence) lack created/updated** |
| Source / provenance                      | ✅ (mostly)      | `provenance` on many; some imported records use `sourceImportId`/`sourceWorksheet`/`sourceRow`                                                                                                                     |
| Status                                   | ✅               | statuses on invoices, obligations, issues, etc.                                                                                                                                                                    |
| Related-record references                | ✅ partial       | `orderId`, `courierSettlementLineId`, `bankTransactionId`, `sourceKey`                                                                                                                                             |

### 4.4 Audit trail

- **No general audit log** of change history (previous value → new value → actor → reason → timestamp → entity). Only `stockMovements` and `importBatches`/`reconciliationIssues` act as partial evidence.
- | **Missing** (spec §7, §8) |

---

## 5. Financial calculations (domain layer)

All calculations live in pure functions under `src/domain/` and are consumed by pages. This is a genuine strength and matches the spec's "calculations in domain services, not in React pages" intent.

| Domain file         | Formulas / behaviour                                                                                                                                                                                                                    | Tests    | Classification                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------ |
| `sales.ts`          | line total, order subtotal, invoice status transitions, `canDeleteProduct`                                                                                                                                                              | `phase3` | **Working and tested**                                                   |
| `settlement.ts`     | `calculateReconciliationSummary` (expected/courier-reported/bank-received/unexpected-deduction/outstanding/total-difference), `refreshReconciliationIssues`, `getMatchedCourierLines` (strict equality), `getUnmatchedBankTransactions` | `phase4` | **Partially implemented** (aggregate summaries only; no matching engine) |
| `cashFlow.ts`       | 30-day daily forecast from opening cash + obligations; `applyScenario` (delay inflow / add expense); low-balance & negative warnings; certainty labels                                                                                  | `phase5` | **Working and tested**                                                   |
| `profitability.ts`  | per-product contribution, weighted mix, contribution margin, break-even, target-profit units, margin of safety, whole-mix rounding, GCD exact-mix step                                                                                  | `phase6` | **Working and tested**                                                   |
| `readinessScore.ts` | 5 weighted components (25/25/20/15/15), renormalisation of available weight, ≥3 categories required                                                                                                                                     | `phase7` | **Working and tested**                                                   |
| `fxtrace.ts`        | gross − fee = net payout; realised rate; benchmark value; benchmark−actual difference; minor-unit rounding                                                                                                                              | `phase8` | **Working and tested**                                                   |
| `commandCentre.ts`  | aggregates settlement/cashflow/profitability/readiness/FX into `CommandCentreSummary`; `buildCopilotContext` builds the 4 fixed topic payloads                                                                                          | `phase9` | **Working and tested** (for the 4 topics)                                |

### 5.1 Known calculation/business-rule gaps vs spec

- **Reconciliation is not a matching engine.** `calculateReconciliationSummary` simply sums all `orders.expectedNetSettlementMinor`, all `courierSettlementLines.reportedNetMinor`, and all credit `bankTransactions.amountMinor`; `allocatedBankMinor` sums allocations whose bank transaction exists. There is no per-order matching, no priority rules, no combined/partial settlement support beyond manual allocations, and `getMatchedCourierLines` only matches when reported == expected.
- **No tolerance-based matching**, no amount+date rules, no candidate suggestions, no confidence/auto-confirm logic, no reversed/returned handling, no currency-separation guard in matching.
- **Over-allocation** is guarded only against the _bank transaction_ amount in `createBankAllocation`; nothing prevents allocating more than a courier line's reported net across multiple allocations, or allocating the same bank credit twice to different courier lines. | **Has a data-integrity risk**
- **Cash Flow Radar** only projects from `financialObligations`; `expenses` are deliberately excluded to avoid double-counting the demo. There is **no recurring-bill generator**, no weekly/quarterly/yearly schedules, no configurable minimum cash buffer per user (threshold is a constant `DEFAULT_LOW_BALANCE_THRESHOLD_MINOR = 2_500_000` = PKR 25,000), no "days of runway", no "lowest forecasted balance/date", no stress-testing of settlement delay/receivable/expense/ad spend/supplier date/restocking beyond the fixed two-change scenario. | **Partially implemented** |
- **Profitability Lab** uses product costs + fixed expenses only; no landed cost components beyond `purchase/packaging/delivery/other`, no COD fee %, no payment-processing fee default (fee defaults to 0), no allocated return cost, no moving-weighted-average inventory valuation, and `stateFromData` has some **demo-specific fallbacks hardcoded by product id** (`product-sh-blk → 50`, `product-tr-blu → 30`, else `20`; `|| 160`; `?? 10_000_000`). | **Partially implemented** + **demo-coupling (data-integrity concern)** |
- **Karobar Score** rules are documented in-code and in README; good. But it is computed on seed/demo records today.
- **FXTRACE** supports USD/EUR/GBP/AED with same-currency provider fee, optional PKR bank credit, benchmark rate, ePRC status, add/edit/delete (`fxRepository`). No platform/transfer/conversion fee fields, no split payouts multiple per invoice (1 payout record per invoice), no multi-invoice allocation from one payout, no ePRC evidence upload. | **Partially implemented**

### 5.2 Money & rounding

- Integer minor units used consistently; `Math.round`/`Math.ceil` used for rounding; `calculateProfitability` guards divide-by-zero. Generally sound.

---

## 6. Sales & Inventory (`src/features/SalesInventoryPage.tsx`, `salesRepository.ts`)

- Tabs: Products, Customers, Orders, Invoices.
- CRUD for products/customers; create orders (draft/confirmed), status transitions with stock reservation/dispatch/release logic, stock returns (sellable/damaged), create invoice from order, record invoice payment, update status/tax, print invoice via `window.print`.
- **Stock lifecycle idempotency** via `sourceKey` on `stockMovements` (reservation/dispatch/return) — tested in `phase3`.
- Product edit writes an `adjustment` movement when physical stock changes.
- | **Working and tested** (for the implemented scope) |
- Gaps vs spec: no order/purchase import wiring to sales (Order template is downloadable but there is no order import target in the import UI), no supplier records/purchase bills, no product cost history UI usage, no invoice print verification in this audit. No `landed cost` inputs.

---

## 7. Settlement Detective (`SettlementDetectivePage.tsx`, `importService.ts`, `settlementRepository.ts`)

**What exists**

- File upload (`.xlsx/.xls/.csv`, ≤10 MB), magic-byte checks, formula rejection, VBA rejection, worksheet + header-row selection, **column mapping** UI to standard fields, row preview with accepted/rejected/duplicate counts, confirm import.
- `importService.parseImportFile`, `guessMappings`, `matrixToObjects`, `parseMinorAmount`, `normalizeDate`, `stringReference`, `createStandardImportCsv`, `downloadStandardImportTemplate`.
- `importCourierRows` / `importBankRows` with provenance + dedupe; settlement batch creation; `createBankAllocation` (guarded against bank-tx over-allocation) / `removeBankAllocation`.
- Displays Orders, courier lines, bank transactions (with allocated totals), manual allocation form, allocation table, reconciliation issues, import history.

**Findings**

| Aspect                                                                                             | Classification            | Notes                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Import parsing/preview/confirm                                                                     | **Working and tested**    | `phase4` covers CSV/XLSX/XLS parsing, duplicate suppression, over-allocation rejection, formulas/oversize rejection                                  |
| Deterministic order→courier→settlement→bank matching engine                                        | **Missing**               | Spec Priority 3. No matching by order ID / tracking / consignment / settlement ref / amount+date; no auto-confirm vs review; no explanation of rules |
| Combined (many orders → one settlement) & partial (one settlement → several credits)               | **Partially implemented** | Supported only via manual `bankAllocations`; no engine, no per-line remaining tracking in UI beyond allocation sums                                  |
| Duplicate / reversed / returned / delayed payouts / disputed / additional deduction classification | **Partially implemented** | `reconciliationIssues` has types but only `unexpected_courier_deduction` and `bank_outstanding` are generated; manual review/accept not wired        |
| Courier fee & return variance / rate cards                                                         | **Missing**               | Spec Priority 4                                                                                                                                      |
| Prevent duplicate allocations / double counting                                                    | **Partially implemented** | Bank-tx over-allocation guarded; per-courier-line over-allocation not guarded; no currency guard in allocations                                      |
| Manual correction with audit (previous/new/user/reason)                                            | **Missing**               | Remove allocation deletes it with no history                                                                                                         |
| Currency handling in imports                                                                       | **Partially implemented** | Only PKR accepted in preview validation                                                                                                              |
| Source row/worksheet references                                                                    | **Working and tested**    | Preserved on records                                                                                                                                 |

---

## 8. Cash Flow Radar (`CashFlowRadarPage.tsx`, `cashFlow.ts`)

- 30-day daily forecast, SVG chart, normal vs changed scenario comparison, incoming/outgoing lists with certainty labels, scenario controls (delay inflow, add expense), low-balance/negative warnings.
- | **Working and tested** (fixed demo snapshot; `phase5`) |
- Missing vs spec: recurring obligations configuration (weekly/monthly/quarterly/yearly/custom, next due date, generate-once), configurable minimum cash buffer + runway days, "lowest forecasted balance & date", scenario controls for receivable amount, advertising spend, supplier payment date, restocking budget, duplicate-occurrence prevention. | **Partially implemented / Missing pieces**

---

## 9. Profitability Lab (`ProfitabilityLabPage.tsx`, `profitability.ts`)

- Weighted contribution, break-even, target-profit units, margin of safety, whole-mix illustrations, what-if comparison; non-persisted.
- | **Working and tested** (math; `phase6`) |
- Gaps vs spec (§4F): no SKU-level landed cost breakdown with configurable cost components, no actual-vs-estimated provenance per input, no return-rate/allocated return cost, no moving weighted-average inventory costing, and demo-specific fallback constants in `stateFromData`. | **Partially implemented** + **demo-coupling**

---

## 10. Karobar Score (`KarobarScorePage.tsx`, `readinessScore.ts`)

- Five explainable components with weights 25/25/20/15/15, unavailable handling, renormalisation, ≥3 valid categories, evidence + improvement steps, explicit "not a credit score" caveat.
- | **Working and tested** (`phase7`) |
- Layout/labels carry phase wording ("PHASE 7 · EXPLAINABLE BUSINESS VIEW"). | **Outdated wording**

---

## 11. FXTRACE (`FXTracePage.tsx`, `fxRepository.ts`, `fxtrace.ts`)

- Create/edit/delete foreign invoices with provider, same-currency provider fee, net payout, optional PKR bank credit + date, benchmark rate/date/source, references, notes, manual ePRC status; live calculation preview.
- | **Working and tested** (`phase8`) |
- Gaps vs spec (§4G): no separate platform/transfer/conversion/other fee components; no realized-rate vs benchmark split of _fees_ vs _FX spread_; one payout per invoice only (no partial/multiple payouts); no multi-invoice allocation; no ePRC evidence upload. | **Partially implemented**
- Wording: "PHASE 8 · MANUAL FOREIGN-PAYMENT TRACKING". | **Outdated wording**

---

## 12. Command Centre (`CommandCentre.tsx`, `commandCentre.ts`)

- Derives dispatched sales, 30-day forecast close, settlement difference, Karobar Score, review items, upcoming events, profitability summary, FX summary from shared records; links to modules; refreshes on `BUSINESS_DATA_UPDATED_EVENT` and window focus.
- | **Working and tested** (`phase9`) |
- Carries "PHASE 9 · CONNECTED OVERVIEW" and "demonstration readiness index" wording. | **Outdated wording**

---

## 13. Business Copilot — detailed investigation

This was investigated in particular, as requested.

### 13.1 Actual frontend request

- `src/services/copilot.ts`:
  - `getCopilotAvailability()` → `GET /api/copilot` → expects `{ available: boolean }`.
  - `requestCopilotExplanation(context)` → `POST /api/copilot` with JSON body `CopilotContext`.
- `src/features/CommandCentre.tsx`: a select (`settlement | cashflow | profitability | readiness`) + an **"Explain with Copilot"** button. It builds the context via `buildCopilotContext(summary, topic)`.
- There is **no free-text question box**, no chat history, no source-record links, no RAG/retrieval.

### 13.2 Actual context sent

`buildCopilotContext` produces only four fixed topic shapes (defined in `domain/commandCentre.ts`):

- `settlement`: 6 numeric fields.
- `cashflow`: 4 numeric fields + 2 dates + event count.
- `profitability`: 3 numeric fields + 3 nullable numbers + issue count.
- `readiness`: score + up to 5 `{id, score, status}` components.

### 13.3 Actual backend route

- **Vercel function:** `api/copilot.js` → `createCopilotHandler(() => ({ apiKey: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL ?? 'openai/gpt-4o-mini', allowedOrigins }))`.
- **Local dev:** `server/copilot.mjs` (HTTP server on `127.0.0.1:3001`, path `/api/copilot`), proxied by Vite (`vite.config.ts` `/api → 127.0.0.1:3001`).
- **Shared handler:** `server/copilot-core.mjs` (`createCopilotHandler`).

### 13.4 Current AI provider — **OpenRouter, not Groq**

- `server/copilot-core.mjs` calls `https://openrouter.ai/api/v1/chat/completions` with `model: config.model`, `max_tokens: 350`, `temperature: 0.2`, `AbortSignal.timeout(20000)`.
- **Environment variables expected:** `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (optional, default `openai/gpt-4o-mini`), `COPILOT_ALLOWED_ORIGINS`. `.env.local` currently mirrors `.env.example` (blank key). **No `GROQ_API_KEY` or `GROQ_MODEL` anywhere.**
- No `VITE_*` secret is used — good.

### 13.5 Is the route deployed as a Vercel function?

- `vercel.json` has `buildCommand: npm run build`, `outputDirectory: dist`, and a catch-all rewrite `/(.*) → /index.html`. The `api/copilot.js` file is the standard Vercel serverless location, and Vercel prioritises filesystem/functions over rewrites. **However this has never been verified by an actual Vercel deployment** (README/TEST_PLAN confirm "no Vercel deployment performed"). | **Unverified (likely functional, untested)**

### 13.6 Why it currently fails / gives limited responses

1. **No key configured** → `GET /api/copilot` returns `available: false`; the UI shows "Copilot is not connected…". This is the current state (`.env.local` key blank).
2. Even with a key, the server **blocks requests without an `Origin` header that is in `allowedOrigins`** (`if (!origin || !allowedOrigins.includes(origin)) → 403`). Same-origin production calls from Vercel do send `Origin`, but the deployed origin must be listed in `COPILOT_ALLOWED_ORIGINS` or every POST 403s.
3. It only answers four **fixed pre-aggregated topics**; it cannot answer arbitrary workspace questions (e.g. "which customers owe me the most?").
4. It is a **single-shot explanation**, not conversational; no record-level context or links.

### 13.7 What needs changing to use Groq

- Replace the OpenRouter URL with Groq's OpenAI-compatible chat-completions endpoint (`https://api.groq.com/openai/v1/chat/completions`) and auth with `GROQ_API_KEY`.
- Require `GROQ_MODEL` explicitly (do not hardcode a model id); render `GROQ_MODEL` from env.
- Add a **health endpoint** (e.g. `GET /api/copilot` reporting route-deployed / key-configured / model-configured / provider-reachable without exposing values).
- Re-architect from four fixed topics to **workspace-grounded Q&A**: the frontend must gather relevant records from IndexedDB, run deterministic domain calculations, build a **minimal, privacy-conscious summary**, and POST question + summary; Groq only narrates; response cites source records; Copilot stays read-only.
- Keep/extend: request/response validation, size limits, timeouts, rate limiting, sanitised logging, request IDs, clear error mapping (missing key, missing model, invalid key, unavailable model, rate limit, outage, invalid response, timeout, server error).
- Update the frontend (`CommandCentre.tsx`, `services/copilot.ts`), `.env.example`, `vercel.json`/Vercel settings docs, `README.md`, `docs/ARCHITECTURE.md`, `docs/AI_RULES.md`.
- **Never** put the secret in `VITE_*`; keep it server-side. | **Open work — Priority 2**

### 13.8 Copilot classification summary

| Aspect                                                                              | Classification                                                                                                                     |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Existing 4-topic explanation path                                                   | **Working and tested** (`copilot-core-check.mjs` + `phase9`)                                                                       |
| Groq integration                                                                    | **Missing** (provider is OpenRouter)                                                                                               |
| Grounded natural-language Q&A / data retrieval                                      | **Missing**                                                                                                                        |
| Health endpoint reporting route/key/model/reachability                              | **Partially implemented** (returns only `available` boolean; no field/reachability detail)                                         |
| Privacy allow-listing / no-record-mutation                                          | **Working and tested**                                                                                                             |
| Robust error handling (invalid key, model unavailable, rate limit, timeout, outage) | **Partially implemented** (generic 502 + HTTP status; no distinct mapping or request IDs)                                          |
| Request ID / structured logging                                                     | **Missing**                                                                                                                        |
| Same-origin preference & documented origin config                                   | **Partially implemented** (origin allow-list enforced, but exact-origin requirement is easy to misconfigure; unverified on Vercel) |
| Vercel deployment of the function                                                   | **Unverified**                                                                                                                     |

---

## 14. Vercel configuration & environment variables

- `vercel.json`: buildCommand, outputDirectory, SPA rewrite. No `functions` config, no route rules; `api/copilot.js` picked up by convention.
- `.env.example`: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `COPILOT_ALLOWED_ORIGINS`.
- `.env.local`: same three (blank key); `.gitignore` excludes `.env*` except `.env.example`. ✅ no secret committed.
- `vite.config.ts`: proxies `/api` to local dev server; no production API base URL handling (relies on same-origin).
- | `vercel.json` **Present but not fully tested**; env-var usage **Partially implemented** (wrong provider for spec; needs `GROQ_API_KEY`/`GROQ_MODEL`); secrets handling **Secure (good)** |

---

## 15. Imports & exports

### 15.1 Imports (`importService.ts`, `SettlementDetectivePage.tsx`)

- ✅ CSV/XLSX/XLS parsing, 10 MB cap, magic-byte checks, formula & VBA rejection, header/worksheet selection, column mapping, preview + confirm, dedupe, provenance, standard templates for orders/courier/bank.
- ⚠️ Only `courierSettlementLines` and `bankTransactions` are actual import targets in the UI; **no order import**, no product/customer/expense/FX/supplier imports, no opening-balance import, no general "import existing business data" onboarding.
- ⚠️ CSV parse has **no formula-injection check** on _read_ (not needed) but more importantly **exports** (below) lack injection protection.
- | **Working and tested** (current scope) / **Partially implemented** vs full spec |

### 15.2 Exports

- Only a **JSON backup** (`backup.ts`: Zod-validated, versioned, `createBackupFile/parseBackupFile/downloadBackup`) and CSV **templates** exist.
- **No CSV or XLSX report exports** (customer/supplier ledgers, aging, courier settlement, reconciliation discrepancies, courier fee variance, expense summary, product profitability, FXTRACE payout summary, inventory, stock movement, audit history). No formula-injection protection in exports. No filter/date-range/entity selection or pre-download summary.
- | **Missing** (spec Priority 5) |

---

## 16. Tests

**Existing (all passing):**

- Vitest scenarios in `src/tests/phase2…phase9.test.ts` — 72 tests, run with `fake-indexeddb/auto` for IndexedDB-backed repository tests.
- Node API checks in `server/copilot-core-check.mjs` — 5 tests (status hides credentials, cross-origin rejection, allow-listed payload + no PII, invalid topic/missing config, provider error sanitised).

**Coverage assessment against spec §11:**

| Required test area             | Coverage today                            | Classification                                                                                                                                                                                                                                           |
| ------------------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reconciliation rules           | Demo sums + dedupe + bank over-allocation | **Partially implemented**                                                                                                                                                                                                                                |
| Courier fee rules / rate cards | —                                         | **Missing**                                                                                                                                                                                                                                              |
| Receipt verification           | —                                         | **Missing**                                                                                                                                                                                                                                              |
| Ledger / Khata aging           | —                                         | **Missing**                                                                                                                                                                                                                                              |
| Cash flow                      | base/stress/scenario + exclusions         | **Present but not fully tested** (no recurring-bill generation)                                                                                                                                                                                          |
| Profitability                  | core math + mix rounding                  | **Working and tested** (no landed cost / return / WA cost)                                                                                                                                                                                               |
| Copilot                        | 5 API checks (OpenRouter)                 | **Partially implemented** — missing tests for missing model id, invalid key, rate limit, timeout, provider outage, empty business records, grounding vs deterministic calc, sensitive-data exclusion breadth, "cannot modify records", and any Groq path |

- Test file naming (`phaseN.test.ts`) is phase-based; should be normalised to functional names eventually.
- `npm run test` = `vitest run && node --test server/copilot-core-check.mjs` — works.

---

## 17. Documentation

| Doc                                      | State                                                                                                                                                                                                            | Classification                            |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `README.md`                              | Accurate-to-code but frames product as "prototype", "hackathon", Ahsan demo, OpenRouter, phase workflow. Needs rewrite to spec §12 structure (what it does, tech, install, dev, env vars, tests, build, deploy). | **Needs update / outdated framing**       |
| `PRODUCT_SPEC.md`                        | Describes intended product incl. phase gating.                                                                                                                                                                   | **Partially aligned**                     |
| `ARCHITECTURE.md`                        | Describes real structure (good) but OpenRouter-centric and phase-labelled; "Phase N" language throughout.                                                                                                        | **Partially aligned**                     |
| `DATA_DICTIONARY.md`                     | Describes entities + demo values; partly field-name drift vs `types/data.ts` (e.g. "SettlementAllocation" vs `BankAllocation`, "CashFlowItem" vs `FinancialObligation`).                                         | **Partially aligned** (drift)             |
| `DESIGN_SYSTEM.md`, `DESIGN_RESEARCH.md` | Present.                                                                                                                                                                                                         | Present (not audited in depth)            |
| `AI_RULES.md`                            | Solid AI-safety rules; still OpenRouter/phase-agnostic wording acceptable.                                                                                                                                       | **Partially aligned**                     |
| `IMPORT_FORMATS.md`                      | Present; matches import service.                                                                                                                                                                                 | **Partially aligned**                     |
| `TEST_PLAN.md`                           | Phase-gated; records real runs incl. xlsx advisory.                                                                                                                                                              | **Needs restructure** (spec §12)          |
| `PHASE_PLAN.md`                          | **Old phase-based documentation** (spec §2 says remove/replace with a feature roadmap).                                                                                                                          | **Outdated — to replace with ROADMAP.md** |
| `KILO_CODE_WORKFLOW.md`                  | Developer workflow, phase prompts.                                                                                                                                                                               | **Outdated development wording**          |
| `CHANGELOG.md`                           | Real changes but "Phase N" headers.                                                                                                                                                                              | **Needs normalising**                     |

**Spec-required docs not yet present as such:** `docs/SECURITY.md`, `docs/RECONCILIATION_RULES.md`, `docs/FINANCIAL_CALCULATIONS.md`, `docs/PRODUCTION_READINESS.md` (being created now), `docs/AI_ARCHITECTURE.md`, `docs/ROADMAP.md`. (`ARCHITECTURE.md`, `DATA_DICTIONARY.md`, `DESIGN_SYSTEM.md`, `PRODUCT_SPEC.md`, `IMPORT_FORMATS.md`, `TEST_PLAN.md`, `CHANGELOG.md`, `README.md` exist but need alignment.)

---

## 18. Security & privacy

| Requirement                                                     | Status                                                      | Classification            |
| --------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------- |
| Server-side secret storage (no `VITE_`)                         | ✅                                                          | **Working and tested**    |
| No secret in repo / `.env.local` ignored                        | ✅                                                          | **Working and tested**    |
| Copilot allow-listed context, no PII/raw files                  | ✅                                                          | **Working and tested**    |
| Output/input validation, size limits, timeout                   | ✅                                                          | **Working and tested**    |
| Origin allow-list (not `*`)                                     | ✅                                                          | **Working and tested**    |
| Rate limiting                                                   | ⚠️ in-memory per-process best-effort (resets on cold start) | **Partially implemented** |
| Sanitised errors                                                | ✅ (no provider details/keys)                               | **Working and tested**    |
| Request IDs / structured logging                                | ❌                                                          | **Missing**               |
| Authentication / authorization / workspace isolation            | ❌ (no accounts)                                            | **Missing**               |
| Safe file handling (size/magic/macros/formulas)                 | ✅                                                          | **Working and tested**    |
| Spreadsheet **export** formula-injection protection             | ❌ (no exports yet)                                         | **Missing**               |
| Dependency safety                                               | ⚠️ `xlsx@0.18.5` high advisory, no fix                      | **Has a security risk**   |
| Audit trail of financial changes                                | ❌ (partial via stock movements/import batches)             | **Missing**               |
| Secure cloud backup / object storage                            | ❌                                                          | **Missing**               |
| Receipt attachment handling (blobs, validation, access control) | ❌                                                          | **Missing**               |
| Local-only data made clear to user                              | ✅ ("Saved on this device only")                            | **Working and tested**    |
| `index.html` / built bundle key scan                            | ✅ no key found                                             | **Working and tested**    |

---

## 19. Per-module classification summary

| Module                                                | Classification                            | One-line reason                                                          |
| ----------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------ |
| Dashboard / app shell                                 | **Partially implemented**                 | Works, but no onboarding/empty workspace; demo-only entry; phase wording |
| Sales & Inventory                                     | **Working and tested**                    | CRUD + stock lifecycle + invoicing tested (`phase3`)                     |
| Settlement Detective (imports)                        | **Working and tested**                    | Parse/preview/confirm/dedupe tested (`phase4`)                           |
| Settlement Detective (matching)                       | **Missing**                               | No deterministic matching engine; manual allocation only                 |
| Settlement allocations integrity                      | **Has a data-integrity risk**             | Per-line over-allocation not guarded; no audit on delete                 |
| Cash Flow Radar                                       | **Partially implemented**                 | 30-day forecast tested; no recurring schedules/runway config             |
| Profitability Lab                                     | **Partially implemented** + demo coupling | Math tested; no landed cost/returns/WA valuation; demo fallbacks         |
| Karobar Score                                         | **Working and tested**                    | Rules/tests solid; outdated wording                                      |
| FXTRACE                                               | **Partially implemented**                 | Manual FX tested; lacks fee components, split/multi payouts              |
| Command Centre                                        | **Working and tested**                    | Aggregates real records (`phase9`); outdated wording                     |
| Business Copilot (frontend/API, OpenRouter, 4 topics) | **Working and tested**                    | Existing 4-topic path works when configured                              |
| Business Copilot (Groq, grounded Q&A)                 | **Missing**                               | Wrong provider; no NL Q&A; no retrieval                                  |
| IndexedDB storage                                     | **Working and tested**                    | Persistence + validation tested                                          |
| Whole-snapshot mutation                               | **Has a data-integrity risk**             | Clear-all-and-rewrite per edit; lost-update risk                         |
| Default workspace / demo isolation                    | **Has a data-integrity risk**             | Demo dataset is the only business; contaminate-on-load                   |
| Backup/restore (JSON)                                 | **Working and tested**                    | Zod-validated versioned backup (`phase2`)                                |
| CSV/XLSX exports                                      | **Missing**                               | Only JSON backup + templates                                             |
| Receipts / document verification                      | **Missing**                               | No upload, statuses, OCR, audit                                          |
| Customer/supplier Khata & aging                       | **Missing**                               | No party ledger/aging buckets                                            |
| Recurring bills / runway alerts                       | **Missing**                               | No recurrence engine/buffer config                                       |
| Authentication / cloud / multi-user                   | **Missing**                               | No accounts, workspace, RLS                                              |
| Audit log                                             | **Missing**                               | No change-history table                                                  |
| Documentation                                         | **Partially aligned**                     | Real docs exist; phase-framed; several required docs missing             |
| Dependencies                                          | **Has a security risk**                   | `xlsx@0.18.5` high advisory, no fix                                      |

---

## 20. Known bugs / exact issues found

1. **Data-integrity — whole-dataset rewrite** (`database.ts:replaceAllBusinessData`, used by all repositories): every mutation reads all stores, mutates, clears all stores, re-inserts. Concurrent tabs or a mid-flight write can lose data.
2. **Data-integrity — per-courier-line over-allocation not prevented** (`settlementRepository.createBankAllocation` only checks bank-tx cap).
3. **Latent schema mismatch** — `backup.ts` `currencyRecordArray` restricts currency to `PKR|USD` for many entity arrays, while FX uses a separate schema allowing EUR/GBP/AED; an entity carrying another currency would fail `validateSharedBusinessData`.
4. **Demo coupling in Profitability Lab** — `stateFromData` hardcodes mix/expense fallbacks keyed to demo product IDs/values.
5. **Dead code / stale logic** — `PlannedModule` is unused; `nav-planned-dot` condition is always false.
6. **Copilot origin guard can silently 403** in deployment if `COPILOT_ALLOWED_ORIGINS` is missing/mismatched (documented fragility, unverified on Vercel).
7. **Build chunk warning** — 868 kB single chunk; no code-splitting.
8. **Security advisory** — `xlsx@0.18.5` prototype pollution + ReDoS; no patched version; restricts accepting untrusted public uploads.
9. **Unverified** — no Vercel deployment ever performed; invoice print preview not verified in this audit; no browser/mobile width review in this audit (no browser run performed).

---

## 21. What already works vs what the spec demands — gap matrix

| Spec area                                  | Present? | Classification            |
| ------------------------------------------ | -------- | ------------------------- |
| Empty production workspace + onboarding    | No       | **Missing**               |
| Sales/inventory/orders/invoices            | Yes      | **Working and tested**    |
| Deterministic reconciliation engine        | No       | **Missing**               |
| Courier fee & return variance / rate cards | No       | **Missing**               |
| Receipt/source-document verification       | No       | **Missing**               |
| Customer/supplier Khata aging              | No       | **Missing**               |
| Recurring bills / runway alerts            | Partial  | **Partially implemented** |
| SKU landed-cost economics                  | Partial  | **Partially implemented** |
| FXTRACE fee & spread                       | Partial  | **Partially implemented** |
| Grounded Copilot (Groq)                    | No       | **Missing**               |
| CSV/XLSX exports                           | No       | **Missing**               |
| Backup/restore (JSON)                      | Yes      | **Working and tested**    |
| Auth / cloud / workspaces / RLS            | No       | **Missing**               |
| Audit trail                                | No       | **Missing**               |
| Docs aligned to spec                       | Partial  | **Partially aligned**     |
| Tests for all financial rules              | Partial  | **Partially implemented** |

