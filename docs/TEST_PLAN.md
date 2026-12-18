# Test Plan

## Phase gate

At each phase, run relevant automated checks and manually inspect the browser. Both teammates approve before the next phase. Report created/changed items, working behavior, commands/checks run, build status, unresolved issues, and exact browser actions to verify.

## Foundation and UI

- `npm run build` and `npm run lint` pass.
- Start `npm run dev`; verify the page loads and hot reload continues.
- Check 320, 360, 390, 430, 768, 1024, and 1440px widths for overflow, clipping, unusable controls, and contrast.
- Verify keyboard navigation and visible focus.
- Phase 1 must not claim storage, calculations, imports, integration, or functional module completion.

## Deterministic business rules (planned)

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
- Fixed monthly costs 130,000; break-even ≈89.66 equivalent / ceil 90; 45/27/18 mix produces revenue 315,000 and operating profit 500.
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
- FX: USD 1,000 − 25 = USD 975; PKR 270,000 / 975 ≈ 276.92; benchmark PKR 273,000; comparison PKR 3,000 and properly caveated.
- No ePRC is represented as officially issued.

## Import tests (Phase 4)

Valid CSV/XLSX mapping, missing/extra headers, malformed dates/numbers, currency mismatch, duplicate rows, empty files, large files, preview/cancel, and no persistence until confirmation. Validate safe behavior with malformed input and preserve source provenance.

## Invoices and records

Test invoice totals (lines, discount, shipping, manual tax), statuses and partial payments. Invoice does not prove receipt. Print preview includes key information and fits common paper sizes. Test accessible field labels, validation messages, empty/error states, keyboard operation and responsive layouts.

## AI (optional)

With provider absent, core flows still work. Verify the prompt context contains only minimal summaries, no private/customer raw data. Model cannot mutate records; unsupported questions return uncertainty, not fabricated facts.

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
