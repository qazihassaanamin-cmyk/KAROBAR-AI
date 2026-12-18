# Changelog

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
