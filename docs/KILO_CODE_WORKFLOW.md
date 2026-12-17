# Kilo Code Workflow and Phase Prompts

Use one phase prompt at a time. Never paste all phases together. Keep the dev preview running. The Driver reviews Kilo's plan before approving edits; the Checker verifies browser behavior and numbers. Only one person/agent edits the shared project at a time.

## Reusable instruction to prepend

> Inspect the current repository and the linked project documentation before making changes. We are working only on Phase **[N]**. First return a short implementation plan and list any assumptions or unclear requirements; do not edit until I approve that plan. After approval, implement only this phase, preserve working behavior, and do not start future-phase features. Use fixed demo data and documented rules; do not invent financial values or claim unavailable integrations. Update relevant documentation and changelog. Run the relevant lint/build/tests and report exactly what ran, results, unresolved issues, and exact browser actions for our manual review. Do not mark the phase approved; the two teammates decide after testing.

## Phase prompts

### Phase 1 — Foundation, documentation, first preview

Create/align README and the required docs: PRODUCT_SPEC, ARCHITECTURE, DATA_DICTIONARY, DESIGN_SYSTEM, DESIGN_RESEARCH, AI_RULES, TEST_PLAN, IMPORT_FORMATS, PHASE_PLAN, CHANGELOG. Review the public product references listed in DESIGN_RESEARCH and record transferable patterns without copying branding/screens. Build only a polished, responsive product/foundation preview shell. It must not pretend financial modules, storage, imports, AI or integrations work. Preserve the existing React/TypeScript/Vite project. Run lint and production build and explain which manual width/browser checks remain.

### Phase 2 — Shared data, fixed demo, local save

Define shared typed business entities and pure domain boundaries; create the deterministic Ahsan Clothing Store seed from DATA_DICTIONARY. Add local-first IndexedDB persistence, load demo, confirmed reset, and data export/backup (and restore only if safely implemented). Persist user changes. No cloud sync. Test repeatable seed, reset confirmation, export/import validation, product/order/courier/bank data totals, and storage failure behavior. Update architecture and data docs.

### Phase 3 — Sales, inventory, customers, invoices

Implement product/customer/order CRUD and multi-line orders, invoice creation/statuses, manual tax, print/PDF via browser, and inventory lifecycle. Confirmed order reserves; dispatch reduces physical stock exactly once; pre-dispatch cancellation releases; only inspected sellable returns restore; damaged returns do not. Linked invoice cannot trigger another stock movement. Invoice is not evidence of payment and no blanket Pakistan tax/legal compliance claim. Test seed stock ends 98 shirts, 57 trousers, 20 jackets after the three dispatched orders; test totals, partial payments, statuses and printing. Update docs.

### Phase 4 — CSV/XLSX imports and Settlement Detective

Implement the preview/validate/confirm import pipeline per IMPORT_FORMATS. Parse values without formulas/macros; do not persist before confirmation. Add source provenance, duplicate review, and manual many-to-many settlement allocations. Reconcile orders → courier report → bank receipts and show separate discrepancy stages. Verify expected PKR 14,750, courier reported 14,250, bank received 14,000, unexplained deduction 500, outstanding bank stage 250, and total gap 750 without double counting. Test partial/batch credits, unmatched rows, duplicates, malformed input, cancel and currency mismatches. Update docs.

### Phase 5 — Cash Flow Radar

Create a daily 30-day forecast from actual opening cash plus dated expected/planned entries; distinguish received money from forecast. Add scenario controls for moving inflows and adding costs; show daily changes, not only a closing total. Use the fixed 17 Dec 2026 scenario. Verify base closing PKR 80,250, no historical B-01/B-02 double-add, no guaranteed disputed 500, and stress close PKR 68,250 after delaying 250 to 3 Jan and adding 12,000 on 22 Dec. Update test/data docs.

### Phase 6 — Profitability Lab

Implement product variable contribution, margin, fixed expenses, user-selected sales mix, weighted averages, break-even revenue/equivalent units, target-profit quantity, margin of safety, and what-if calculations. Validate inputs and rounding. Verify weighted price 3,500, variable cost 2,050, contribution 1,450, margin about 41.43%; fixed cost 130,000; 90-unit example 45/27/18 and PKR 500 profit; target example theoretical 159 vs exact-mix 160 and PKR 102,000 profit. Label equivalent units theoretical. Update docs.

### Phase 7 — Karobar Score

Implement the explainable Business Readiness Index from documented component rules: settlement 25%, cash reserve 25%, profitability 20%, receivables 15%, records 15%. Show each component, source and reason. Require at least three valid components and renormalize only available weights; unavailable data is not zero. Explain improvements. Never call it a credit score, predict loan eligibility/approval, or fabricate an aggregate. Test missing-category combinations and boundaries. Update docs.

### Phase 8 — FXTRACE

Implement manually entered foreign invoice/provider fee/net payout/PKR credit, dates, reference IDs, realized and benchmark rates, estimated comparison and ePRC register. Use explicit currencies/rates; never sum currencies directly. Verify USD 1,000 − 25 = 975; PKR 270,000 / 975 ≈ 276.92; benchmark PKR 273,000; illustrative comparison PKR 3,000. Clearly label fictional placeholder documents and caveat comparison as non-guaranteed and benchmark as user-provided, not official. Update docs.

### Phase 9 — Command Centre and optional Copilot

Build a unified overview from existing shared records and calculations only, with actual/imported/expected/projected/demo provenance labels. Add optional AI explanation only behind a service boundary, using minimum summarized/anonymized data. The model cannot calculate truth or mutate records; core app must work with AI unavailable. Test questions with known evidence, missing information, provider failure, and privacy boundary. Do not add pretend integrations. Update docs.

### Phase 10 — Regression, polish, deployment

Run the complete TEST_PLAN, lint, production build and available automated tests. Review keyboard accessibility, reduced motion, browser zoom, print, and 320/360/390/430/768/1024/1440 widths; fix material issues. Verify demo reset/export and all cross-module calculations. Deploy to Vercel only after both teammates approve the tested build; document actual URL, environment/config, limitations, and rollback approach. Do not claim checks or deployment not performed.

## End-of-phase report checklist

Kilo reports: created/changed files; implemented behavior; what was intentionally deferred; exact checks/commands and pass/fail; build result; issues remaining; browser steps and responsive widths for the Checker; documentation updated. The team records approval/rejection in PHASE_PLAN and CHANGELOG. Do not start the next prompt until approval and GitHub handoff are complete.
