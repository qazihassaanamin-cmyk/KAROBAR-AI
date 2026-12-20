> **Current release:** Supabase backup is locked pending hosted validation. The local workspace, backup exports and file restore remain active. No automatic upload or cloud authentication is initiated.

# Release update — 20 December 2026

Private Supabase backup is now implemented as an optional account-scoped snapshot with authentication, owner-only RLS, revision checks, explicit restore and opt-in automatic backups. See [cloud setup](CLOUD_SETUP.md). The deployed database still requires running the SQL migration and verifying authentication and isolation in a test project. Full relational multi-user storage, roles, live synchronization and shared staff workflows remain future work. The original assessment below is retained as historical context, not a current feature inventory.

# Current acceptance update

See [Product excellence update](PRODUCT_EXCELLENCE_UPDATE.md) for the latest test evidence and remaining gaps. This does not certify full production readiness; live provider/printing and finance reconciliation still need acceptance.

---

# KAROBAR IQ — Production Readiness Assessment

**Assessment date:** 2026-12-18
**Based on:** the codebase audit in [`docs/CODEBASE_AUDIT.md`](CODEBASE_AUDIT.md)
**Repository:** local working copy of `https://github.com/qazihassaanamin-cmyk/KAROBAR-AI.git`
**No application logic was changed to produce this assessment.**

---

## Release Readiness Report (latest — after Priorities 1–10)

**Classification: a working local demo / local limited beta. NOT a multi-user production application.**

### What works now (implemented and covered by automated tests)
- Shared IndexedDB workspace with validated persistence and versioned JSON backup/restore.
- Onboarding (create an empty business; sample business is opt-in and labelled); professional wording; consistent KAROBAR IQ identity.
- Sales & Inventory (products, customers, orders, stock lifecycle, invoices, payments).
- Imports (CSV/XLSX/XLS, column mapping, dedupe, formula/macro rejection).
- Settlement Detective: **deterministic order→courier→bank matching**, review queue, manual correction with audit, courier partners + effective-dated rate cards, courier fee/return variance, reports.
- Cash Flow Radar: 30-day forecast, min cash buffer, runway, lowest balance/date, scenarios (delayed receivable, unexpected expense, changed supplier date), recurring obligations generated once into the schedule.
- Khata & Aging: customer/supplier ledgers, payment allocation (no over-allocation/double posting), aging buckets, adjustments/reversals.
- Receipt/document verification: attachment (JPG/JPEG/PNG/WebP/PDF, 10 MB), original blob stored, validation, manual confirmation, audit; statuses `verified`/`needs_review`/`flagged`.
- Profitability Lab: weighted mix/break-even + per-SKU unit economics (landed cost, fees, return cost, contribution, margins, return rate, actual vs estimated, moving weighted average).
- Karobar Score (explainable readiness index), Command Centre, FXTRACE (fees vs FX spread, partial/pooled payouts).
- Business Copilot on **Groq** (read-only grounded Q&A + field-level health endpoint).
- CSV/XLSX exports for orders, invoices, customer/supplier ledgers, receivables/payables aging, settlement discrepancies, courier fee variance, expenses, product profitability, inventory, stock movements, FXTRACE, audit history, and workspace backup — with filters and formula-injection protection.

### Checks actually performed (latest run)
- `npm run lint` — passed.
- `npm run test` — Vitest suite and 8 Node Copilot tests passed after Workstream D changes.
- `npm run build` — succeeded after Workstream D changes.
- Local Copilot health (`GET http://127.0.0.1:3001/api/copilot`) — `available: true`, `provider: groq`, `keyConfigured: true`, `modelConfigured: true`, `providerReachable: true`, `modelAvailable: true` (key never returned).

### Not verified / cannot be claimed here
- **Vercel deployment not verified** — the Vercel CLI is not available in this environment, so the deployed URL, Vercel function logs, SPA refresh on a nested route, and Copilot on the deployed domain were **not** tested. (No claim they work; configure env vars, redeploy, then check `GET /api/copilot` and one live question.)
- Manual browser click-through at 320/360/390/430/768/1024/1440px and invoice printing were **not** run in this environment.
- UI entry controls for some newer data (editing product landed-cost fields; adding partial/pooled FX payouts via forms; recurring occurrence generation is on-demand, no scheduler) are limited — the underlying data/repository and displays exist.

### Still missing for a genuine multi-user production application
- Authentication, business workspaces + membership/roles, cloud database with workspace-level isolation/RLS, secure object storage, centralised backups, cross-device sync & conflict handling, migration from IndexedDB.
- Distributed/authenticated rate limiting, request logging infrastructure.

**Required environment variables (server-side only, never `VITE_`):** `GROQ_API_KEY`, `GROQ_MODEL`, `COPILOT_ALLOWED_ORIGINS` (optional for same-origin Vercel; set to the exact deployed origin if cross-origin).

> The sections below are the original audit assessment and remain a valid record of the starting state.

---

## 0. Release-status statement (honest)

KAROBAR IQ today is a **browser-local, single-user beta** — it is **not** a production-ready multi-user SaaS platform, and it is **not yet** the connected platform in the upgrade specification. It can be shown as a **demo after the Priority 1–2 fixes below**, because the existing modules work on real entered/imported data _within one browser_. It cannot be launched as a shared production product until authentication, cloud storage, workspace isolation, and backups exist (see §5).

> Per the specification: _"Do not confuse a successful demo deployment with a fully production-ready financial SaaS product."_

---

## 1. Existing strengths (keep, don't rebuild)

1. **Pure domain layer.** Financial rules live in testable functions (`src/domain/*`) separate from React and storage — exactly the architecture the spec asks for.
2. **Solid automated test base.** 72 Vitest tests + 5 Node API checks all pass; they cover stock lifecycle, import parsing/dedupe, reconciliation sums, cash-flow scenarios, profitability math, readiness scoring, FX math, and Copilot privacy behavior.
3. **Validated persistence & backups.** Zod-validated shared snapshot, versioned JSON backup/restore with explicit confirmation, IndexedDB via `idb`.
4. **Safe import pipeline.** Size limit (10 MB), magic-byte type check, switch-off of formulas/macros, preview→confirm, duplicate detection, source-row provenance, templates.
5. **Responsible AI design.** Server-only secret, origin allow-list, allow-listed aggregate payload, bounded request/response, no PII/raw files sent, output labelled AI-generated, app fully usable without AI.
6. **Clean secret hygiene.** No key in repo or built bundle; `.env.local` ignored; no `VITE_*` secret.
7. **Honest UI caveats.** "Not a credit score", "saved on this device only", "no bank or courier connections", "manual records" are already surfaced.
8. **Build & tooling healthy.** `lint`, `build`, and `test` all succeed.

These foundations mean most remaining work is **adding modules and wiring**, not rewrites.

---

## 2. Critical bugs & integrity risks (fix before anything else)

| #   | Severity                | Issue                                                                                                                                                                                                       | Where                                                                                      |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------ |
| 1   | 🔴 Critical (product)   | **No empty workspace / onboarding.** A business can only be created by loading the fictional Ahsan demo; the demo seeds fictitious transactions into the same stores real data would use. Violates spec §2. | `src/App.tsx`, `src/data/demoData.ts`                                                      |
| 2   | 🔴 Critical (integrity) | **Whole-snapshot mutation** on every edit (clear-all → put-all). Lost-update risk with concurrent tabs/actions.                                                                                             | `src/services/database.ts`, all repositories                                               |
| 3   | ✅ Resolved (Priority 2) | **Copilot now runs on Groq** with a field-level health endpoint and **read-only grounded Q&A** (question box + deterministic facts). Verified with a live Groq smoke test. See `docs/AI_ARCHITECTURE.md`. | `server/copilot-core.mjs`, `src/features/CommandCentre.tsx`, `src/domain/commandCentre.ts` |
| 4   | 🟠 High                 | **Per-courier-line over-allocation** not prevented (only the bank-transaction cap is enforced).                                                                                                             | `src/services/settlementRepository.ts`                                                     |
| 5   | 🟠 High                 | **`xlsx@0.18.5` has a high-severity advisory** (prototype pollution + ReDoS) with no fix; restrict accepting untrusted public uploads.                                                                      | `package.json`                                                                             |
| 6   | 🟠 High                 | **Latent schema drift**: `backup.ts` restricts many entity currencies to `PKR                                                                                                                               | USD` while FX allows EUR/GBP/AED; cross-currency records would fail validation.            | `src/services/backup.ts` |
| 7   | 🟡 Medium               | **Demo-coupled fallbacks** in Profitability Lab (hardcoded mix/expense by demo IDs).                                                                                                                        | `src/features/ProfitabilityLabPage.tsx`                                                    |
| 8   | 🟡 Medium               | **Stale/dead code**: unused `PlannedModule`, always-false `nav-planned-dot`.                                                                                                                                | `src/App.tsx`                                                                              |
| 9   | 🟡 Medium               | **Copilot origin fragility**: POST 403s if `COPILOT_ALLOWED_ORIGINS` missing/mismatched; unverified on Vercel.                                                                                              | `server/copilot-core.mjs`, `api/copilot.js`                                                |
| 10  | 🟡 Medium               | **No audit trail** of financial changes (only partial via stock movements/import batches).                                                                                                                  | data model                                                                                 |
| 11  | 🟢 Low                  | **868 kB single JS chunk** (no code-splitting); large-chunk build warning.                                                                                                                                  | `vite.config.ts`                                                                           |

---

## 3. Missing production requirements (by spec section)

### 3.1 Data persistence & cloud (spec §6)

- ❌ User accounts / authentication.
- ❌ Business workspaces + membership + role permissions.
- ❌ Cloud database (e.g. managed Postgres/Supabase) with **workspace-level row-level security**.
- ❌ Workspace-level data isolation (and a test proving one workspace can't read another's data).
- ❌ Secure object storage for documents.
- ❌ Automated / centralised backups & documented restore.
- ❌ Cross-device sync & conflict handling.
- ❌ Documented migration plan from IndexedDB → cloud without data loss.
- ⚠️ Existing `workspaceId`/`businessId` fields absent from all entities (single implicit business).

### 3.2 Financial data & audit rules (spec §7)

- ❌ `workspaceId` + consistent `createdAt/updatedAt` on all financial entities.
- ❌ General change-history/audit table (previous value → new value → actor → reason → timestamp → entity).
- ⚠️ Reversal/avoid hard-delete policy not enforced (FX delete removes payout/PRC/evidence outright).
- ⚠️ Idempotent import exists for imports, but app-level edits are not versioned.

### 3.3 Security & privacy (spec §8)

- ❌ Auth/authorisation enforcement on backend.
- ❌ Spreadsheet **export** formula-injection protection (exports themselves are missing).
- ⚠️ In-memory per-process rate limit (resets on cold start; not per-user).
- ❌ Request IDs + structured sanitised logging.
- ❌ File/attachment content validation & access control (not built yet).
- ⚠️ `xlsx` advisory unresolved.

### 3.4 Advanced business modules (spec §4)

| Module                                      | Needed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Settlement Detective matching engine** | Deterministic matching by order ID → tracking/consignment → settlement ref → amount(+date tolerance) → amount+courier+context; combined & partial settlements; duplicate/reversed/unmatched handling; auto-confirm vs manual review; explanation of rule/fields/allocated/remaining; over-allocation & double-count prevention; manual correction with audit.                                                                                                                                   |
| **B. Courier fee & return variance**        | Courier partners; configurable rate cards with effective dates (flat/zone/weight/COD %/COD flat/return/fuel/remote/service/tax); expected vs actual, difference, %; "rate card missing" ≠ zero; variance reports & filters.                                                                                                                                                                                                                                                                     |
| **C. Receipt/source-document verification** | Upload JPG/JPEG/PNG/WebP/PDF; attach to expense/supplier bill/purchase/payment; statuses exactly `verified`/`needs_review`/`flagged`; manual confirmation required (OCR never auto-verifies); extracted-field suggestion; validation checks (missing date/amount/vendor, duplicate ref/file, line-item & subtotal+tax≠total, currency, negatives, conflicting links) with rounding tolerance; audit trail; original never overwritten; local blob storage documented (or cloud object storage). |
| **D. Customer & supplier Khata aging**      | Party ledgers (opening balance, invoices/bills, payments, credit notes/adjustments, partial allocation, running balance); aging buckets `Not yet due`, `0–7`, `8–15`, `16–30`, `30+` by due date; drill-down to invoices; no over-allocation / double posting; documented as **subledger**, not double-entry.                                                                                                                                                                                   |
| **E. Recurring bills & runway alerts**      | Recurring schedules (weekly/monthly/quarterly/yearly/custom, start/end/next-due, amount, currency, category, payee, status, notes), generate-once; configurable minimum cash buffer; runway days, lowest forecast balance+date, next major obligation, scenario compare; stress inputs (settlement delay, receivable amount, expense, ad spend, supplier date, restocking budget, buffer).                                                                                                      |
| **F. SKU landed-cost economics**            | Configurable cost components (purchase, import/procurement, packaging, inbound transport, storage, outbound shipping, COD fee, payment-processing fee, discounts, promotions, return cost, damaged-stock loss, other); landed cost breakdown; contribution/margin/gross margin/return rate/qty/total contribution; actual-vs-estimated labelling; consistent inventory cost method (e.g. moving weighted average) documented.                                                                   |
| **G. Advanced FXTRACE**                     | Separate platform/transfer/conversion/other fees; fees vs FX-spread split; gross→net foreign→expected PKR at benchmark→actual PKR→realised rate→FX difference→total spread; multi-invoice allocation from one payout; multiple/partial payouts per invoice; ePRC documentation status without inventing documents.                                                                                                                                                                              |
| **H. Grounded Copilot**                     | NL question box; frontend retrieves relevant records + runs deterministic calculations + sends minimal summary; Groq narrates; cites source records; read-only; "insufficient data" honesty; privacy exclusions; explicit notice that context is sent to AI provider.                                                                                                                                                                                                                           |
| **I. Exports**                              | CSV + XLSX for filtered ledgers, aging, courier settlement, discrepancies, courier fee variance, expense summary, product profitability, FX payout, inventory, stock movements, audit history, full backup; filter/date-range/entity selection; formula-injection protection; pre-download summary; read-only.                                                                                                                                                                                  |

### 3.5 Copilot / Groq specifics (spec §5) — ✅ implemented (Priority 2)

- ✅ Provider is **Groq** (OpenAI-compatible chat-completions).
- ✅ Uses `GROQ_API_KEY` and `GROQ_MODEL` (server-side only). No `VITE_GROQ_API_KEY`; no OpenRouter references remain in the app.
- ✅ Model ID comes from `GROQ_MODEL` and is sent explicitly in every request (no guessed/hardcoded model).
- ✅ Health endpoint `GET /api/copilot` returns field-level state (`available`, `provider`, `routeDeployed`, `keyConfigured`, `modelConfigured`, `model`, `originAllowListConfigured`, `originAllowListSize`) without returning the key.
- ✅ Request IDs, distinct error mapping (missing key/model, invalid key, unavailable model, rate limit, outage, invalid response, timeout), sanitised structured logging.
- ⚠️ Vercel function deployment still not verified from this workspace; configure `GROQ_API_KEY`, `GROQ_MODEL`, `COPILOT_ALLOWED_ORIGINS`, redeploy, and verify `GET /api/copilot` + one real question.
- ✅ Copilot tested against real workspace data (demo dataset): "How many courier settlement amounts remain unpaid?" → correct deterministic result (1 unpaid line, O-103, PKR 250); unsupported question correctly says data is insufficient.
- Grounded Q&A design is documented in [`docs/AI_ARCHITECTURE.md`](AI_ARCHITECTURE.md); security in [`docs/SECURITY.md`](SECURITY.md).

### 3.6 Documentation (spec §3, §12)

Need to create/align: `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `DATA_DICTIONARY.md`, `DESIGN_SYSTEM.md`, `AI_ARCHITECTURE.md`, `SECURITY.md`, `IMPORT_FORMATS.md`, `RECONCILIATION_RULES.md`, `FINANCIAL_CALCULATIONS.md`, `TEST_PLAN.md`, `PRODUCTION_READINESS.md` (this file), `ROADMAP.md`, `CHANGELOG.md`, `README.md`. Remove phase-based docs/wording (`PHASE_PLAN.md`, `KILO_CODE_WORKFLOW.md`, phase labels in UI, "prototype/hackathon/Ahsan demo" framing).

---

## 4. Copilot — now resolved (Priority 2), remaining caveats

**Resolved:** switched to Groq (`GROQ_API_KEY`, `GROQ_MODEL`); field-level health endpoint; read-only grounded Q&A (free-text question + deterministic facts + source links) alongside the four summary-explanation topics; request IDs, error mapping, timeouts, sanitised logging; tested live against the demo workspace.

**Remaining caveats (honest):**
1. **Origin check** — POST still requires the exact `Origin` in `COPILOT_ALLOWED_ORIGINS`; must be configured to the deployed domain or it 403s.
2. **Rate limiting** is best-effort, per-process, unauthenticated (resets on cold start).
3. **Vercel deployment unverified** — need to set env vars, redeploy and verify `GET /api/copilot` + one live question.
4. **No auth** — read-only and payload-filtered, but the endpoint is public unless Vercel access controls are enabled.
5. **Not a persisted conversation** — single-shot answers; no chat history stored.

**To fix (see Priority 2):** switch to Groq (`GROQ_API_KEY`, `GROQ_MODEL`, explicit model in request), add a field-level health endpoint, build a read-only grounded-question flow (frontend retrieves relevant records → deterministic calc → minimal privacy-safe summary → Groq narrates → cite records), add request IDs/error mapping/timeouts, document same-origin + Vercel settings + redeploy, and test "How many courier settlement amounts remain unpaid?" against deterministic output.

---

## 5. Financial data risks (consolidated)

- **Fictional data in the default workspace** — no clean onboarding path; risk of presenting demo numbers as real.
- **Lost-update risk** — whole-snapshot rewrite on each mutation.
- **Over-allocation** on courier lines (only bank-tx capped).
- **No audit trail** — cannot explain "what changed and why" (a core product question).
- **Hard deletes** — FX delete removes linked records without a reversal event.
- **Currency schema drift** — `PKR|USD` restriction vs EUR/GBP/AED FX.
- **Demo-coupled fallbacks** in Profitability Lab can silently inject demo assumptions.
- **No workspace scoping** — single implicit profile; no isolation.
- **No cloud backup** — data lives only in one browser profile; clearing site data loses everything.

---

## 6. Recommended implementation order

Ordered so the app stays usable throughout and yields a credible **demo** fast, then moves to **production**.

**Priority 1 — Audit & stabilize (this document completes the "audit" half)**

- [done] Audit + write `CODEBASE_AUDIT.md` and `PRODUCTION_READINESS.md`.
- Empty default workspace + onboarding (create business profile, add products/customers, import existing data, record opening balances, set currency, configure courier partners, configure obligations); isolate sample data as an explicitly labelled _optional_ sample workspace, never auto-loaded.
- Remove outdated phase/demo/prototype wording from UI and docs; replace `PHASE_PLAN` with `ROADMAP`.
- Fix stale/dead code; fix `backup.ts` currency schema drift; harden allocation validation.
- Keep `lint` / `build` / `test` green; run production build.

**Priority 2 — Business Copilot on Groq**

- Switch provider to Groq; `GROQ_API_KEY` + `GROQ_MODEL`; explicit model; field-level health endpoint; request IDs; error mapping; timeouts; rate limiting; sanitised logging; same-origin/Vercel docs; redeploy & verify.
- Grounded, read-only NL Q&A: frontend retrieval of relevant records → deterministic calculations → minimal privacy-safe summary → Groq narrates → cite source records; honest "insufficient data".
- Test with real workspace data against deterministic totals.

**Priority 3 — Deterministic reconciliation engine** (spec §4A) → **Priority 4 — Courier fee & return variance / rate cards** (spec §4B) → **Priority 5 — Exports, backups & audit** (CSV/XLSX reports + formula-injection protection + audit table + JSON backup/restore).

**Then (after core is stable):** Priority 6 receipt/document verification → 7 customer/supplier Khata aging → 8 recurring bills/runway alerts → 9 SKU landed-cost profitability → 10 advanced FXTRACE fee/spread → 11 auth + cloud + workspace isolation + migration (needed before calling it multi-user production).

---

## 7. What is realistic before the second application must be completed

Given a second application also needs to be built, the following is a sensible **minimum** to reach a trustworthy _demo_ without risking a half-finished product:

- ✅ **Priority 1 core**: empty workspace + onboarding; remove outdated wording; schema/backup hardening; keep tests/build green. _(High value, moderate effort.)_
- ✅ **Priority 2**: Groq Copilot (health endpoint + grounded read-only Q&A on workspace data + tests). _(Spec's headline differentiator; moderate effort.)_
- ✅ **Priority 3 (core)**: deterministic matching engine for exact order ID / tracking / settlement ref / amount+date, combined & partial settlements, duplicate/over-allocation prevention, explainable matches. _(Largest new piece; scope to the core matching + review flow.)_
- ✅ **Priority 5 (core)**: CSV/XLSX exports of the most important reports (ledgers/aging if present, reconciliation discrepancies, expense summary, product profitability, FX payout, inventory) **with formula-injection protection**.

**Best realistically deferred** until after the second application: receipt document verification + OCR, recurring bills/runway engine, full SKU landed-cost costing, advanced FXTRACE fee split, full auth + cloud + RLS migration. These are substantial and the spec explicitly says not to represent them as done until implemented.

**Non-negotiable honesty:** until auth + cloud + isolation + backups exist, the product must be described as a **local/limited beta**, never as a fully production-ready multi-user SaaS.

---

## 8. Acceptance criteria status (spec §13)

| Criterion                                                          | Status                                                |
| ------------------------------------------------------------------ | ----------------------------------------------------- |
| App opens reliably                                                 | ✅ (build passes; not browser-verified in this audit) |
| Existing modules work                                              | ✅ (tests pass; fixed demo scope)                     |
| Business data persists correctly                                   | ✅ local, ⚠️ whole-snapshot rewrite risk              |
| Default workspace empty or real user data                          | ❌ demo-only entry                                    |
| Imports work                                                       | ✅ courier/bank; ❌ orders/other                      |
| Reconciliation works                                               | ⚠️ manual allocation only; ❌ matching engine         |
| Courier discrepancies explainable                                  | ⚠️ only aggregate + 2 issue types                     |
| Cash Flow Radar uses shared records                                | ✅ (obligations-based)                                |
| Profitability consistent                                           | ✅ math; ⚠️ demo fallbacks; ❌ landed cost            |
| Karobar Score documented rules                                     | ✅                                                    |
| FXTRACE explicit currencies/rates                                  | ✅                                                    |
| Copilot grounded on workspace                                      | ✅ (Groq read-only Q&A; Vercel deploy still unverified) |
| Copilot failure doesn't break app                                  | ✅                                                    |
| Exports work                                                       | ❌ (JSON backup only)                                 |
| Financial changes traceable                                        | ❌ audit trail missing                                |
| Mobile layouts usable                                              | ⚠️ not verified in this audit                         |
| No secrets exposed                                                 | ✅                                                    |
| Tests actually run                                                 | ✅ (72 + 5 passed; audit coverage partial)            |
| Production build succeeds                                          | ✅                                                    |
| **Multi-user production launch** (auth, cloud, isolation, backups) | ❌ not present                                        |

---

## 9. Summary recommendation

Keep and extend the existing base — don't rebuild it. First: **empty-workspace onboarding + wording cleanup + schema/allocation hardening + keep checks green** (Priority 1). Immediately after: **make the Copilot work on Groq as a grounded, read-only workspace Q&A with a real health endpoint** (Priority 2). Then build the **deterministic reconciliation engine** (Priority 3) and **CSV/XLSX exports** (Priority 5) before the second application, and defer the heavier modules (receipts, Khata, recurring bills, landed cost, advanced FX, auth/cloud) until afterward — documenting honest status rather than claiming completion.

