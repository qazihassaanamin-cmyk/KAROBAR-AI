# KAROBAR IQ — Roadmap (Workstream-Driven)

This roadmap replaces old phase-gated plans with priority-ordered **Workstreams (A–I)** aligned with the Retail Commerce & Financial Operations specification. Status is recorded strictly from verified source inspection and real command runs.

Status legend: **Done** · **In progress** · **Ready / Not started** · **Blocked / External**

---

## Latest verification

The Workstream D implementation was checked with `npm test` (**205 Vitest tests passed**), `npm run lint` (passed), and `npm run build` (passed). The build reports a non-blocking warning that the minified JavaScript bundle exceeds 500 kB (about 1.24 MB). `src/tests/retailCatalogue.test.ts` separately passes all 11 migration, catalogue, receiving, costing, return and backup cases. No browser click-through or live Vercel deployment was performed for this workstream.

---

## Workstreams

| Workstream | Scope | Status | Notes |
|---|---|---|---|
| **A — Repository Audit & Doc Alignment** | Audit source, run checks, create retail/data/flow/AI/UX specs, align roadmap | **Done** | 6 docs created/updated; exact baseline defects recorded |
| **B — UX Redesign & Shop Overview** | Responsive application shell and shared-data shop overview | **Done (automated)** | Latest workspace lint, test and build checks pass; live browser viewport review remains pending. |
| **C — Parent Products, Variants & Purchasing** | Parent `Product` + SKU variants, location balances, safe legacy migration, supplier purchasing, partial receipts, WAC, landed costs, bills/payments and purchase returns | **Done (automated)** | 11 focused tests cover migration/rollback, historical links, SKU/barcode behavior, location stock, partial/over-receipt, duplicate receipt, costing, bill/return behavior and backup. Bulk catalogue import/mass edit and browser UI review remain outstanding; purchase workflows accept PKR only. |
| **D — POS, Sales Channels, Returns & Inventory Lifecycle** | Fast POS counter checkout (barcode search, split tenders, cash drawer), unified channels (`pos`/`whatsapp`/`instagram`/`website`/`marketplace`/`cod`/`wholesale`), atomic posting, inspected returns & exchanges | **Done (automated)** | POS page at `/pos`, `postSaleAtomic`, `recordSaleReturn`, cash drawer open/close, product search. 43 new tests pass; lint/test/build all pass. |
| **E — Shop Analytics & Segmentation** | Customer RFM segmentation (configurable cutoffs, separate from credit balance), Product ABC (net revenue & contribution), XYZ demand stability (history-gated), velocity & days of cover | **Not started** | Pure domain selectors with drill-through |
| **F — Connect Finance Modules to Shop** | Connect POS tenders, COD payouts, PO deposits, supplier bills & FXTRACE import/export events to Cash Flow Radar (30/60/90d), Profitability Lab profit bridge, and versioned Karobar Score | **Not started** | Strict no-double-counting rules; verified against Nisa Apparel example |
| **G — Harden Reconciliation, Khata, Receipts & Exports** | Traceable discrepancy filters, receipt review inside purchases/expenses/payments, multi-currency Khata/aging discipline, expanded variant/channel/PO/POS exports | **Not started** | Preserves existing matching & formula-injection tests |
| **H — Global AI Assistant & Module Intelligence** | Multi-turn "Ask KAROBAR" (General + Business-aware modes), typed domain tools, contextual module drawers, validated/confirmed draft actions, full optionality when Groq unavailable | **Not started** | Extends existing Groq server endpoint without exposing `GROQ_API_KEY` |
| **I — Full End-to-End Release Verification** | Nisa Apparel & Lifestyle connected integration suite, browser click-through across 320–1440px, button/function inventory, lint/test/build & honest release report | **Not started** | — |

---

## Multi-User Cloud Production (Deferred Beyond Workstream I)

Auth, multi-tenant workspaces/roles, cloud database with row-level security, object storage, centralised backups, and distributed rate limiting remain out of scope for the local-first retail build and must be documented honestly as deferred until implemented.
