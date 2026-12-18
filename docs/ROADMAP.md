# KAROBAR IQ — Roadmap (Workstream-Driven)

This roadmap replaces old phase-gated plans with priority-ordered **Workstreams (A–I)** aligned with the Retail Commerce & Financial Operations specification. Status is recorded strictly from verified source inspection and real command runs.

Status legend: **Done** · **In progress** · **Ready / Not started** · **Blocked / External**

---

## Latest verification — 2026-12-18 audit

Fresh checks from the current application directory:

- `npm test` — passed: **205 Vitest tests across 16 files**, followed by **8 Node Copilot tests** (all passed).
- `npm run lint` — passed.
- `npm run build` — **failed** during `tsc -b`: 20 TypeScript errors, concentrated in `src/tests/posRepository.test.ts` (stale/inconsistent fixtures, optional shared-data arrays, outdated POS types, and return inputs missing `staffId`). Vite bundling did not run.
- Browser click-through, the specified viewport/accessibility checks, invoice/receipt printing, and deployed Vercel/Groq checks were not run.

The passing Vitest command does not establish a successful production build; Vitest transpilation does not run the TypeScript project build. Earlier test/build totals in other docs are historical and are superseded by this current check result.

---

## Workstreams

| Workstream | Scope | Status | Notes |
|---|---|---|---|
| **A — Repository Audit & Doc Alignment** | Audit source, compare requirements, align product/data/flow/AI/UX specs and roadmap | **Done (audit/docs)** | Source inspected; docs updated to distinguish current code from targets. Existing test suite passes, but the current production build fails as recorded above. Git remote was inspected and not changed. |
| **B — UX Redesign & Shop Overview** | Responsive shell and shared-data overview | **Partial** | Design system, shell, date/channel/product filters, comparisons, KPI/trend and separate product rankings exist. Location/category filters, category performance and some exact drill-throughs are missing. Browser/accessibility/viewport review is unverified. |
| **C — Parent Products, Variants & Purchasing** | Parent/variant catalogue, location balances, safe migration, purchasing/receiving/costing | **Partial; substantial foundation** | Schema-v7 migration, SKU/barcode handling, per-location stock, POs, partial receipts, quarantine, WAC, landed costs, bills/payments and returns exist with focused automated tests. Bulk catalogue operations, full editing and matching, counts/transfers/approvals, foreign-currency purchasing and browser acceptance remain. |
| **D — POS, Sales Channels, Returns & Inventory Lifecycle** | POS, unified channels, atomic posting, returns/exchanges and inventory lifecycle | **Partial** | POS search/cart/variant selection, tender posting and return repository exist. Customer add/select, cashier attribution, drawer expected-cash variance, persistent receipt details, full refund/exchange/payment reversal, and channel-aware lifecycle UI remain incomplete. Current TypeScript build errors are in POS tests. |
| **E — Shop Analytics & Segmentation** | Customer RFM; product ABC by revenue/contribution and history-gated XYZ; velocity/cover | **Not started** | Overview calculations are present, but no RFM/ABC/XYZ domain implementation or segmentation UI was found. |
| **F — Connect Finance Modules to Shop** | Link shop events to cash flow, profit bridge, FXTRACE and versioned readiness | **Partial foundations; integration not verified** | Cash-flow, profitability, Khata, readiness and incoming FX calculations exist. Automatic event connections/replacements and the exact Nisa reconciliation are not established. Outgoing foreign supplier payments and linked import landed cost are missing. |
| **G — Harden Reconciliation, Khata, Receipts & Exports** | Traceable matching, embedded document review, currency discipline and expanded reports | **Partial** | Matching, rate cards, Khata, document review and filtered CSV/XLSX exports exist. Full connected acceptance figures, module-embedded review, broader POS/variant/segment exports and unified audit history remain incomplete or unverified. |
| **H — Global AI Assistant & Module Intelligence** | General + business-aware multi-turn assistant, typed tools and confirmed drafts | **Partial baseline** | Server-side Groq health and grounded read-only single-turn Q&A exist. Threads, global/contextual entry points, typed repository-backed tools and structured approval-gated actions are not implemented. |
| **I — Full End-to-End Release Verification** | Nisa connected fixture, browser/control inventory, target viewports and honest release gate | **Not started** | Exact figures, browser/accessibility, Vercel route refresh and deployed Groq have not been verified. |

---

## Multi-User Cloud Production (Deferred Beyond Workstream I)

Auth, multi-tenant workspaces/roles, cloud database with row-level security, object storage, centralised backups, and distributed rate limiting remain out of scope for the local-first retail build and must be documented honestly as deferred until implemented.

---

## Recommended next sequence

1. Repair the POS test/type drift that blocks `npm run build`; preserve and correct tests rather than weakening TypeScript checks.
2. Implement Workstream E’s deterministic RFM/ABC/XYZ calculations and drill-through UI, including insufficient-history handling.
3. Implement Workstream F’s source-event mapping and idempotent cash/profit/FX connections; prove no double counting with the Nisa acceptance fixture.
4. Close critical Workstream D POS/customer/drawer/receipt/refund/exchange gaps and the relevant Workstream G review/export gaps.
5. Expand the existing Copilot only after deterministic business tools and source links are available.
6. Run Workstream I as a release gate, including browser, accessibility, responsive, deployment and full numerical acceptance checks.

Do not label the application production-ready based on route presence or passing unit tests alone. The current supported characterization remains a local-first, single-user beta; the production build is currently blocked by TypeScript errors.
