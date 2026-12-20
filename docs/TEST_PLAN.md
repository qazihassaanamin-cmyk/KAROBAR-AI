# Test Plan

## Automated test inventory (latest Workstream C verification)

## Final release verification — 20 December 2026

- Current branch used: `release-fix-final`, based on `3f6fd2d`.
- `npm ci`, `npm run lint`, `npm run build`, and `npm test` passed. The build has non-blocking large-chunk warnings for spreadsheet and application bundles.
- Browser preview verification passed at 320, 390, 430, 768, 1024, and 1440px across the route inventory with no document-level horizontal overflow or page errors.
- Startup, both demo shops, real-business setup, returning-shop behavior, demo reset/switch, start-over cancellation and confirmed clearing, backup export/restore, and cloud-lock behavior passed through isolated Playwright profiles.
- Dedicated smoke scripts passed for startup/return, local release/routes, Kiryana, demo files, voice, accounting, welcome, practice documents, release hardening, UI workflows, direct voice, and cloud-lock redirect behavior.
- The stale cloud smoke test was replaced with a cloud-lock test; it now verifies `/cloud` redirects, no cloud UI/sign-in/action appears, and no Supabase request is made.
- Kiryana manual-barcode POS smoke verifies a PKR 620 cash sale opens a receipt, adds exactly one order/tender/invoice/payment record, dispatches stock once, reduces Atta on hand by one, and survives refresh.
- Clothing practice workbooks verify eight courier and eight bank rows, duplicate reimport rejection, COD-2 at PKR 1,950 expected / PKR 1,750 reported / PKR 1,750 bank, and COD-3 at PKR 5,450 expected and courier / PKR 5,350 bank / PKR 100 remaining shortfall.
- The interactive tutorial contains 17 guided sections covering startup, overview, catalogue, purchases, POS, voice drafts, sales, Khata, documents, settlements, cash flow, profitability, analytics, exports, reset/restore and shop health.
- Tutorial smoke verified section selection, pause, refresh resume, skip and 390px mobile fit. Progress is saved per active workspace with a section index and completed-section list.
- Ask KAROBAR workspace context now includes active business identity/type, currency, snapshot date, record counts, today/week/month/all-time net sales and profit, low stock, receivables/payables, settlement totals and open issue counts. Updated IndexedDB records are re-read on each question.

| Suite | File | Focus |
|---|---|---|
| Core data/stock | `phase2.test.ts`, `phase3.test.ts` | shared data, backups, stock lifecycle |
| Imports/matching | `phase4.test.ts`, `matching.test.ts` | import parsing/dedupe, deterministic matching, courier fees |
| Cash flow | `phase5.test.ts`, `khata.test.ts` | forecast, runway, buffer, recurring, Khata/aging |
| Profitability/score | `phase6.test.ts`, `phase7.test.ts` | mix/break-even, SKU economics, Karobar Score |
| FX | `phase8.test.ts`, `skuFx.test.ts` | FX math, fee-vs-spread, partial/pooled payouts |
| Copilot | `phase9.test.ts`, `server/copilot-core-check.mjs` | context allow-listing, Groq API tests |
| Documents | `documents.test.ts` | attachment validation, verification workflow, audit |
| Exports | `exports.test.ts` | formula injection, filters, totals, read-only |
| Catalogue and purchasing | `retailCatalogue.test.ts` | legacy migration/rollback, variants/SKU/barcode, location stock, receiving, costing, returns, backup |

**Latest verified result:** `npm test` → **162 Vitest tests passed (15 files) + 8 Node Copilot tests passed.** `npm run lint` passed. `npm run build` succeeded with a non-blocking warning that the minified JavaScript bundle is about 1.24 MB. Browser verification of the new catalogue/purchasing UI was not performed.

### Exports
- Formula-injection cells (`=`, `+`, `-`, `@`, tab, CR) are prefixed with `'` in CSV and XLSX.
- Filters (date range, currency, status, customer, supplier, product, courier) restrict rows correctly.
- Exported totals match interface calculations; empty reports emit headers only; special characters kept; identifiers kept as text.
- Exporting never mutates the shared snapshot (verified by a JSON before/after comparison).

## Manual checks still required (not run in this environment)
- Browser click-through at 320/360/390/430/768/1024/1440px, keyboard focus, and invoice print preview.
- Deployed Vercel URL: SPA refresh on a nested route, `GET /api/copilot`, one live Copilot question, Vercel function logs.

## How to test a change

For each change, run the relevant automated checks and manually inspect the browser. Report created/changed items, working behavior, commands/checks run, build status, unresolved issues, and exact browser actions to verify.

## Foundation and UI

- `npm run build` and `npm run lint` pass.
- Start `npm run dev`; verify the page loads and hot reload continues.
- Check 320, 360, 390, 430, 768, 1024, and 1440px widths for overflow, clipping, unusable controls, and contrast.
- Verify keyboard navigation and visible focus.
- A new workspace starts empty; the optional sample workspace is loaded only on request and is clearly labelled as sample data.

## Deterministic business rules

### Seed and stock
- Demo load/reset is repeatable and has explicit confirmation for destructive reset.
- Three initial products, orders, settlement rows, credits and expenses exactly match DATA_DICTIONARY.md.
- Dispatch orders once: stock ends 98 shirts, 57 trousers, 20 jackets. Invoice linkage must not reduce stock again.
- Reserve on confirmed order; cancellation before dispatch releases reservation; sellable return restores only after receipt/inspection; damaged return does not add sellable stock.

### Settlement reconciliation
- Expected 14,750; courier reports 14,250; bank credits total 14,000.
- Flag unexplained O-102 extra deduction 500.
- Show bank outstanding 250 separately and total expected-to-bank difference 750, without double counting.
- Support many-to-many/manual allocations; B-01 11,000 covers O-101 and O-102 reported settlement; B-02 3,000 partially covers O-103. Detect duplicate imports and unmatched records.

### Cash flow
- Snapshot 17 Dec 2026; opening 100,000; base close 80,250 using only future dated records.
- Do not add historical B-01/B-02 a second time or disputed 500 as guaranteed inflow.
- Stress case moves 250 from Dec 20 to Jan 3 and adds 12,000 expense Dec 22; show daily balance change and close 68,250 in the 30-day horizon.
- Distinguish actual opening cash, expected financial obligations and estimated scenario-only expense.
- Allow changing expected date, delay days, expected amount, expense date and expense amount; compare normal and changed daily trajectories without mutating saved records.
- Warn at projected closing cash below PKR 25,000 and separately identify a negative balance.
- Treat financial obligations as the cash schedule; do not also add duplicate expense-analysis records to the forecast.

### Profitability
- Weighted price 3,500; weighted variable cost 2,050; weighted contribution 1,450; margin ≈41.43%.
- Fixed monthly costs 130,000; break-even ≈89.66 equivalent / ceil 90; break-even revenue ≈PKR 313,793.10; 45/27/18 mix produces revenue 315,000 and operating profit 500.
- Target profit 100,000: 159 theoretical equivalent units; exact mix uses 160 whole items and yields profit 102,000.
- Validate zero/negative inputs, mix totals, rounding and divide-by-zero safely.
- What-if product selection, prices, costs, sales mix, fixed expenses and target profit compare against the untouched baseline; edits do not persist to shared records.
- Margin of safety uses planned volume against theoretical break-even; rounded product-mix allocations sum exactly to planned whole units.
- Separate discount and COD/payment fee assumptions reduce contribution correctly; defaults are zero and must not duplicate costs already recorded under Other variable.
- Exact 50/30/20 illustrations: 90 units = 45/27/18, revenue 315,000, contribution 130,500, profit 500; target case 160 = 80/48/32, revenue 560,000, contribution 232,000, profit 102,000.

### Score and FX
- Score requires at least three valid components and renormalizes only available weights; unavailable components are not treated as zeros.
- Score weights are 25/25/20/15/15; test all five component rules and explanations, missing category, zero-score valid categories, applied weights summing to 100%, and no published index below three valid categories.
- Receivables tests use outstanding invoice/obligation values, exclude settled balances, and prevent linked invoice and obligation double-counting. Empty shared data makes all unsupported components unavailable with explicit improvement guidance.
- Confirm unavailable areas explain why they are omitted and show useful record-improvement guidance. Confirm the page says it is not an official credit score or an eligibility prediction.
- Browser review: load the Ahsan demo, verify all five weights and visible evidence; remove one category's source records and confirm it is unavailable while remaining weights total 100%; remove enough data to leave fewer than three valid categories and confirm no index is shown; test a valid zero score; check narrow/mobile layout and keyboard access.
- FXTRACE: USD 1,000 − USD 25 = USD 975; PKR 270,000 / USD 975 ≈ PKR 276.92/USD; benchmark value PKR 273,000; benchmark-minus-actual PKR 3,000 with a clear illustrative caveat.
- No ePRC is represented as officially issued.

### Workstream C — Parent products, variants and purchasing

- Migrate a legacy version-six IndexedDB without changing existing product IDs or losing order/invoice/movement links; an invalid migration must abort and retain the prior version and records.
- Restore a legacy backup and verify that it receives deterministic default variants, a default location, stock balances and cost history. Round-trip a current backup containing variants, purchases and location balances.
- Create/edit a parent with multiple variants; enforce case-insensitive SKU uniqueness across the business; keep barcode separate and report duplicates without silently treating them as unique.
- Verify per-variant, per-location balances and synchronized variant/parent summaries; manual adjustments create traceable movements.
- Verify PO create/edit/cancel rules and that POs affect incoming, never on-hand. Post partial receipts; good quantities update on-hand once, damaged quantities enter quarantine, received amounts update weighted-average cost, and aggregate over-receipt is rejected.
- Repeat a receipt/source key and confirm it is not posted twice. A supplier bill linked to a receipt changes payable only, not stock; a second linked bill is rejected.
- Allocate freight/customs/other landed costs by supported methods; integer minor-unit allocations must sum exactly to the source amount and update variant cost history without another stock movement.
- Record a purchase return and verify per-location stock reduction and linked supplier credit-note balance. Supplier payment allocation must reduce the bill outstanding without changing inventory.
- Confirm backup/restore preserves all new stores. Purchasing/landed costs are PKR-only; browser UI, barcode scanner hardware, bulk import/edit and print-label output still require manual review or remain out of scope.

### Phase 8 FXTRACE tests

- Pure calculation tests verify gross less fee, net payout, realized rate, benchmark value and benchmark-minus-actual difference with minor-unit rounding.
- Test USD demo values and supported EUR, GBP and AED invoice currencies; reject unsupported currencies, invalid/non-positive invoice amounts, negative fees, fees that eliminate the payout, negative bank credits and non-positive benchmark rates.
- Save an invoice before bank credit: net payout remains available while realized rate and benchmark difference are explicitly unavailable. A benchmark value may be shown without implying a bank receipt.
- Validate dates and currency fields at the repository/backup boundary. Test provider fee currency consistency and reject duplicate invoice numbers.
- Create, reload, edit and remove a shared FX invoice; verify linked payout and ePRC register records are kept in sync and unrelated shared records are preserved.
- Review all payment journey stages, dates, currency labels, provider/bank references, notes, supporting-document references and editable ePRC status. Confirm the fictional placeholder is clearly labelled and no issuance or integration is claimed.
- Browser review: load the demo, verify USD 1,000 / USD 25 / USD 975 / PKR 270,000 / PKR 276.92 per USD / PKR 273,000 / PKR 3,000; create an invoice without bank credit; edit/save it after receipt; inspect validation and empty states, keyboard access and 320/360/390/430/768/1024/1440px layouts.

### Phase 9 Command Centre and Copilot tests

- Verify dispatched order totals, settlement reconciliation, cash forecast, readiness score, profitability, stock warnings, upcoming movements and FXTRACE counts against their shared records and existing domain functions.
- Verify incomplete/empty data produces unavailable or empty states rather than fabricated values. Cross-currency payout amounts must remain counts unless a currency is explicitly displayed.
- Follow every overview link and confirm it opens the owning module. Update a shared record, return to Dashboard or focus the Dashboard tab, and confirm the summary refreshes.
- Check narrow widths (320/360/390/430px), tablet and desktop for overflow, clipped labels, readable values and operable keyboard controls.
- With no API key or API process, confirm the status explains Copilot is unavailable while every non-AI feature still works. Production build must not require a key.
- Verify Copilot sends a request only after the user clicks Explain. Inspect the normalized server request and confirm it contains only the chosen topic’s allowlisted aggregate fields—no customer contact data, names, notes, raw files, statements or credentials.
- Test API status, unsupported topic/schema rejection, oversized request rejection, disallowed/missing Origin, provider failure/timeout and a successful mocked provider response. Confirm output is visibly labelled AI-generated and never persisted to shared records.
- Confirm the key is read from `.env.local` locally or server-only Vercel environment configuration, `.env.local` is ignored, no `VITE_` secret is used, and the built frontend contains no configured credential.
- For a public Vercel deployment, set `GROQ_API_KEY`, `GROQ_MODEL`, and the exact `COPILOT_ALLOWED_ORIGINS` server-side; add deployment access controls or authenticated rate limiting before broad public use. Verify the health endpoint (`GET /api/copilot`) and one live grounded question after deploying.

## Import tests (Phase 4)

Valid CSV/XLSX mapping, missing/extra headers, malformed dates/numbers, currency mismatch, duplicate rows, empty files, large files, preview/cancel, and no persistence until confirmation. Validate safe behavior with malformed input and preserve source provenance.

## Invoices and records

Test invoice totals (lines, discount, shipping, manual tax), statuses and partial payments. Invoice does not prove receipt. Print preview includes key information and fits common paper sizes. Test accessible field labels, validation messages, empty/error states, keyboard operation and responsive layouts.

## AI (optional)

With the provider absent, core flows still work. Verify the prompt context contains only minimal summaries, no private/customer raw data. Model cannot mutate records; unsupported questions return uncertainty, not fabricated facts. API credentials are server-only and never part of the prompt or frontend build.

## Phase 2 shared data tests

- Load Demo creates Ahsan Clothing Store exactly once and saves all shared stores in IndexedDB.
- Refresh/reopen the app loads the same saved business and record counts.
- Reset Demo asks for confirmation and restores the fixed seed rather than retaining edited records.
- Load Demo asks before replacing a non-empty saved business.
- Restore asks for confirmation and rejects malformed JSON, unsupported backup format/version, missing store arrays, or backups without exactly one business profile.
- Export downloads a JSON file that parses as a valid backup and restores the complete shared snapshot.
- Storage failure shows a readable status rather than a fake success.
- Automated Vitest checks verify the exact three products, post-dispatch stock, courier 14,250, bank 14,000, issues 500/250, IndexedDB reload, and backup round trip.

## Phase 2 automated coverage

Vitest currently checks exact product and stock seed values, the 14,750 / 14,250 / 14,000 settlement stages, the 500 and 250 separate findings, 100,000 / 80,250 / 68,250 cash snapshots, 130,000 fixed costs and weighted profitability values, PKR/USD currency separation, IndexedDB reload, backup round trip, corrupt/unsupported backup rejection, and repeated demo loading without duplicates.

## Phase 3 sales tests

Vitest checks one-time confirmed/dispatched stock movement, reservation release on cancellation, sellable versus damaged returns, draft invoice stock/payment separation, partial/full payment records, and safe product deletion. Browser review should also test product/customer forms, order line totals, status changes, invoice print output, low-stock labels and all responsive widths.

## Phase 3 automated coverage

Vitest currently checks product creation/editing and stock adjustment, customer creation/editing, multi-product order totals, invoice draft/payment separation, manual tax, partial/full payments, one-time dispatch, cancellation reservation release, sellable/damaged returns, safe linked-product deletion, and the three demo stock balances. Browser manual tests remain required for product/customer forms, invoice print/PDF, status controls, mobile tables and empty/error states.

## Phase 4 import and reconciliation tests

- CSV, XLSX and XLS parsing accepts or rejects files using both extension and content checks.
- XLSX worksheet selection and header-row selection preserve source-row numbers.
- Headers map to the standard fields and unmapped required fields are rejected.
- Invalid amounts, dates, currencies and directions remain visible as rejected rows.
- Duplicate references plus same amounts/dates are identified and not saved twice.
- Leading-zero text references remain leading-zero text in preview and accepted records.
- Excel formulas and VBA/macro workbooks are rejected and never evaluated.
- One bank credit can allocate amounts across multiple courier lines/orders.
- The demo checks settle at 14,750 expected, 14,250 reported, 14,000 bank, 500 courier deduction, 250 bank outstanding and 750 final difference.

## Phase 5 automated coverage

- 30-day forecast uses the Ahsan snapshot: opening PKR 100,000, incoming PKR 30,250, outgoing PKR 50,000, and base closing PKR 80,250.
- Delayed payment date, delay days and changed amount affect the forecast only; saved obligations remain unchanged.
- Scenario-only expense is estimated, updates daily closing cash, and triggers low/negative balance dates when appropriate.
- Paid/received cash obligations do not reappear as future movements.
- Historical B-01/B-02 credits and the disputed PKR 500 courier deduction do not appear as future inflows.

## Phase 5 browser review

- Load the Ahsan Clothing Store demo, open Cash Flow Radar and verify normal close PKR 80,250 and default changed close PKR 68,250.
- Change payment date, delay days and amount; verify the dotted changed trajectory and comparison amount update while normal stays fixed.
- Change expense date/amount, test both PKR 25,000 low-balance and negative-balance warnings, then reset the demo scenario.
- Verify all event labels (Actual, Expected or Estimated), list amounts/dates, mobile layouts, keyboard operation and responsive chart scrolling.

## Phase 6 automated coverage

- Pure domain tests verify per-product contributions, margins, exact weighted values, break-even and target units, break-even revenue, margin of safety and plan operating profit.
- Tests cover price/cost/mix changes, product exclusion, fixed-expense and target changes, invalid/non-positive inputs and whole-mix rounding.
- Tests separately verify a selling-price-only change, one-time discount/payment-fee assumptions, and exact whole-mix financial outcomes at both 90 and 160 units.
- Ahsan acceptance values: weighted price PKR 3,500, variable cost PKR 2,050, contribution PKR 1,450, break-even 89.66 / 90, target 158.62 / 159, and illustrative 160-unit plan profit PKR 102,000.

## Phase 6 browser review

- Load Ahsan Clothing Store and verify each product contribution (PKR 1,000 / 1,500 / 2,500) and baseline weighted/threshold values.
- Change product selection, price, each variable cost and mix; inspect normalization notice and baseline/what-if comparison.
- Edit each fixed expense, target profit and planned units; verify margin of safety and illustrative operating profit recalculate.
- Reset to demo values and confirm shared product/expense records remain unchanged; check keyboard controls and responsive layouts.

## Phase 10 QA record

### Automated checks run

- `npm run test`: passed, 72 Vitest tests and 5 Node API tests.
- `npm run lint`: passed.
- `npm run build`: passed. Vite emitted a non-blocking warning for the 868.49 kB minified JavaScript chunk (269.82 kB gzip).
- `npm audit --omit=dev`: did not pass cleanly; one high-severity `xlsx` advisory reports prototype pollution and regular-expression denial of service, with no fix available.
- Frontend/build scan found no embedded OpenRouter-style key or `VITE_*` key/token/secret variable. `.env.local` is ignored. Copilot status endpoint returned `available: false` without server credentials.
- `vercel.json` parses and specifies `npm run build`, `dist`, and a single-page-app fallback. No Vercel deployment or live Function test was performed.

### Browser checks completed

- Browser QA used an isolated `127.0.0.1:5174` origin so test writes did not touch the existing `localhost:5173` data.
- Dashboard empty/demo states, module deep routes, all four Command Centre metric links and a settlement summary link were reviewed. Demo summaries included dispatched order value PKR 15,500, forecast close PKR 80,250, settlement difference PKR 750 and Karobar Score 77.
- Baseline Settlement Detective values were checked: expected PKR 14,750, courier PKR 14,250, bank PKR 14,000, deduction PKR 500, outstanding PKR 250 and total difference PKR 750.
- Cash Flow Radar showed baseline PKR 80,250 and changed/stress close PKR 68,250.
- Sales & Inventory product/customer/order workflows were exercised; a confirmed order was dispatched and stock reduced once. A draft invoice for PKR 2,400 was created.
- CSV, XLSX and XLS import preview/confirmation workflows were exercised. Re-selecting the same CSV after cancelling its preview worked.
- FXTRACE demo arithmetic showed USD 1,000 gross, USD 25 fee, USD 975 net, PKR 270,000 credit, approximately PKR 276.92/USD realized rate, PKR 273,000 benchmark value and PKR 3,000 difference. A QA FX record was edited and remained after refresh.
- Seven app routes were measured at 320, 360, 390, 430, 768, 1024 and 1440px; no page-level horizontal overflow was observed. The order editor at 320px and horizontal scrolling of the cash-flow chart were also checked.
- At 320px, the sidebar close button, clicking outside the open sidebar, and navigation from the open menu were tested. A close button was added inside the mobile sidebar after the original menu toggle proved covered while open. All buttons on the seven reviewed routes had an accessible text or label.
- Export generated a valid version-2 JSON backup; restoring it recovered the QA snapshot (4 products, 2 customers, 4 orders, 5 bank records). Reset then restored the fixed demo snapshot (3 products, 1 customer, 3 orders, 2 bank records). The existing `localhost:5173` browser data was not modified.

### Not verified or still unresolved

- Invoice print popup/output did not open reliably in browser automation; printing and save-as-PDF remain unverified.
- Dashboard refresh after an underlying record mutation was not explicitly retested. Full keyboard-only navigation, screen-reader behavior, and invoice print popup/output remain unverified.
- Live Copilot provider behavior is untested because no API key is configured. The core app and local API status work with Copilot unavailable.
- Vercel preview/deployment, production environment configuration, and serverless route execution remain untested. Configure access controls before broad public use; the app has no user sign-in and the endpoint rate limit is best-effort.
- The high-severity spreadsheet dependency advisory and large-bundle build warning remain open.
