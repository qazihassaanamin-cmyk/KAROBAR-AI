# Phase Plan

**Rule:** Sequential work only. Current phase must be tested and approved by both teammates before the next begins. No jumping ahead.

| Phase | Goal | Minimum acceptance | Status |
|---|---|---|---|
| 1. Foundation, docs, first preview | Permanent project guide and responsive initial site shell | Required docs present; app runs; build/lint pass; preview reviewed; no future features misrepresented | Implemented; lint/build pass; responsive browser review and team approval pending |
| 2. Shared data and demo | Typed shared model, fixed demo seed, local persistence, load/reset/export | Repeatable seed; IndexedDB behavior verified; backup/export and confirmed reset; storage limitations explained | Implemented; 8 automated tests pass; browser interaction and team approval pending |
| 3. Sales, inventory, customers, invoices | CRUD and controlled stock lifecycle | Orders/invoices, statuses, calculations, stock reservation/dispatch/returns tested; print preview checked | Implemented; 11 Phase 3 automated tests pass; browser print/mobile review and team approval pending |
| 4. Imports and Settlement Detective | CSV/XLSX preview/import and three-stage reconciliation | Validated imports; allocations; exact PKR 14,750 / 14,250 / 14,000 stages; 500 + 250 = 750 without double count | Implemented; import/reconciliation tests pass; browser file review and team approval pending |
| 5. Cash Flow Radar | 30-day daily cash forecast and scenarios | Base close 80,250; stress close 68,250; delayed balance trajectory, no duplicated/historical inflows, and actual/expected/estimated labels covered | Implemented and user-approved; 6 Phase 5 automated tests pass; manual browser review and second-teammate approval pending |
| 6. Profitability Lab | Product contribution, mix, break-even and target | Ahsan weighted figures; exact 90- and 160-unit mix outcomes; discount/fee treatment; and non-persisted what-if comparisons tested | Implemented; 10 automated tests pass; browser review and approval pending |
| 7. Karobar Score | Explainable readiness index with missing-data policy | All five documented category rules; at least three valid categories; available-weight renormalization; unavailable data explicit; no credit/loan claims | Implemented; 11 automated tests pass; browser review and both teammate approvals pending |
| 8. FXTRACE | Foreign invoices, fees, payout and benchmark comparison | USD/EUR/GBP/AED records; exact USD/PKR calculation; missing-credit handling; editable shared records; caveat and fictional ePRC placeholder clear | Implemented; automated tests, lint/build pass; arithmetic/width browser checks complete; user confirmed teammate approvals; full create/edit/save browser review not independently confirmed here |
| 9. Command Centre and optional Copilot | Unified overview; optional safe explanation layer | Shared data only; verified values; privacy constraints; app works with AI unavailable | Implemented; user confirmed both teammate approvals; automated checks pass; dashboard summaries, links and responsive widths checked; provider is not configured and live Copilot remains unverified |
| 10. Full testing, polish, deployment | Regression, accessibility/responsive review, Vercel preparation | Report verified checks, limitations and deployment requirements; do not claim untested features | In progress; responsive fixes and Vercel configuration added; 72 Vitest and 5 API tests, lint/build, import/export/restore/reset and responsive workflows pass; no Vercel deployment; spreadsheet advisory and invoice-print verification remain open |

## Phase workflow

1. Inspect the repository; ask Kilo for a phase-specific plan before coding.
2. Person A (Driver) reviews/approves the plan. Person B (Checker) checks requirements.
3. Implement only current phase; keep dev preview running.
4. Test calculations, controls, responsive widths and relevant automated checks.
5. Fix issues and retest. Both teammates explicitly approve or reject.
6. Update relevant docs and CHANGELOG; commit and push only approved work.
7. The other teammate fetches/pulls before becoming the next Driver. Never have two agents edit the shared project simultaneously; never force-push.

See [KILO_CODE_WORKFLOW.md](KILO_CODE_WORKFLOW.md) for the reusable plan-first instruction and copy-ready prompt for each phase.
