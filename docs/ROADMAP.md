# KAROBAR IQ — Roadmap

This roadmap replaces the earlier phase-based plan. It lists work by **priority**, not by sequential phase gates, and records honest implementation status. A feature is not "complete" merely because a page exists — it is complete only when implemented and tested.

Status legend: **Done** · **In progress** · **Not started** · **Planned after launch**

---

## Priority 1 — Stabilise and present as a professional product

| Item                                                                                                                     | Status      |
| ------------------------------------------------------------------------------------------------------------------------ | ----------- |
| Codebase audit (`docs/CODEBASE_AUDIT.md`) and production readiness (`docs/PRODUCTION_READINESS.md`)                      | Done        |
| Remove phase-based / hackathon / prototype wording from the UI and docs; consistent KAROBAR IQ identity; remove taglines | Done        |
| New workspaces start empty; onboarding form to create a business + clear first-step actions                              | Done        |
| Sample data isolated (opt-in "sample business", clearly labelled, never auto-loaded)                                     | Done        |
| Replace `PHASE_PLAN.md` with this priority-based roadmap                                                                 | Done        |
| Remove stale/dead UI (unused planned-module placeholder, planned nav dots, phase chips)                                  | Done        |
| Harden per-courier-line allocation validation; fix backup currency schema drift                                          | Not started |
| Reduce whole-snapshot rewrite risk (targeted store updates / concurrency guard)                                          | Not started |

## Priority 2 — Business Copilot (Groq)

| Item                                                                                                  | Status      |
| ----------------------------------------------------------------------------------------------------- | ----------- |
| Groq provider (`GROQ_API_KEY`, `GROQ_MODEL`, explicit model), server-side only                        | Done        |
| Field-level health endpoint without exposing the key                                                  | Done        |
| Read-only, grounded Q&A (question + deterministic facts + source links) and four summary explanations | Done        |
| Request IDs, error mapping, timeouts, sanitised logging, best-effort rate limit                       | Done        |
| Test against real workspace data; live smoke test                                                     | Done        |
| Verify on a Vercel deployment (env vars, redeploy, health + live question)                            | Not started |

## Priority 3 — Automated order-to-courier-to-bank reconciliation

| Item                                                                                                                              | Status      |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Deterministic matching engine (order ID → tracking → consignment → settlement reference → amount candidate review; configurable date tolerance) | Done |
| Combined settlements (many orders → one settlement) and partial / multiple bank credits for one settlement (allocated within remaining amounts) | Done |
| Duplicate / unmatched handling, review queue, currency guard, over-allocation prevention | Done |
| Explanation per match (rule, fields, allocated, remaining) and manual correction with reason + `matchAuditLog` audit record | Done |
| Reports: discrepancy queue, unpaid settlement list, unmatched transactions, return fee report | Done |

## Priority 4 — Courier fee and return variance

| Item                                                                                                                               | Status      |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Courier partners and configurable rate cards with effective dates (flat/zone/weight/COD %/COD flat/return/fuel/remote/service/tax) | Done |
| Expected vs actual fee comparison; "missing rate card" ≠ zero                                                                      | Done |
| Variance per order and by courier partner (explanation per order); date/order filters pending                                       | Partial |

## Priority 5 — Exports, backups and audit

| Item                                                                                                                                                                                | Status      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| JSON backup export/restore (validated, versioned)                                                                                                                                   | Done        |
| CSV/XLSX report exports (orders, invoices, customer/supplier ledgers, aging, settlement discrepancies, courier fee variance, expenses, product profitability, inventory, stock movements, FXTRACE, audit history, workspace backup) with filters and formula-injection protection | Done |
| General change-history audit trail                                                                                                                                                  | Not started |

## Priority 6 — Receipt and source-document verification

Status: **Done (core workflow).** Upload JPG/JPEG/PNG/WebP/PDF (type + magic-byte + 10 MB checks), store original blobs in IndexedDB, attach to expense/supplier bill/purchase/payment without duplicating records, statuses exactly `verified` / `needs_review` / `flagged` with mandatory human confirmation (extraction never auto-verifies), validation checks (missing fields, totals, line items, duplicates, currency, negatives), audit trail, and the original is never overwritten. OCR is not bundled — extraction is manual/suggestion only (a later enhancement). See [`RECEIPT_VERIFICATION.md`](RECEIPT_VERIFICATION.md).

## Priority 7 — Customer and supplier Khata / ledger aging

Status: **Done.** Customer and supplier Khata ledgers (opening balance, invoices/bills, payments, credit/debit adjustments, running balance), one-to-many partial payment allocation with over-allocation and duplicate-posting guards, and aging buckets Not yet due · 0–7 · 8–15 · 16–30 · 30+ by due date with inspectable rows. A customer/supplier sub-ledger — not a full double-entry system. See [`KHATA_AGING_RECURRING.md`](KHATA_AGING_RECURRING.md).

## Priority 8 — Recurring bills, working capital and runway alerts

Status: **Done (core).** Recurring schedules (weekly/monthly/quarterly/yearly/custom, generate-once into `financialObligations` so they appear in Cash Flow Radar), mark-paid/skip, configurable minimum cash buffer, runway days, lowest forecast balance and date, days-until-negative, and scenario inputs for delayed receivables, unexpected expenses and changed supplier payment dates. No background scheduler (occurrences are generated on demand and are idempotent).

## Priority 9 — SKU landed-cost economics

Status: **Done (core).** Profitability Lab now shows per-SKU landed cost, fees, return cost allocation, net contribution, contribution margin, gross margin, sales quantity and return rate (actual vs assumed), identifies lowest-margin and loss-making SKUs, labels actual vs estimated costs, uses a documented moving weighted-average inventory method, prevents double-counting courier fees, and supports configurable order-fee allocation (by quantity / revenue / equal / none). Configurable landed-cost fields are edited on the product record (UI for editing the new landed-cost fields is a later addition; values can be set on the Product record).

## Priority 10 — Advanced FXTRACE fee and settlement spread

Status: **Done (core).** FXTRACE now records platform/transfer/conversion/other foreign fees, provider-applied rate, and shows the fee total separately from the FX-rate effect vs the user's benchmark. Partial payouts (multiple per invoice) and pooled payouts (one bank credit allocated across multiple invoices) are supported with explicit currencies. Every rate/benchmark is user-entered — no invented rates or ePRCs. (Multi-payout and pooled-payout entry UI is available through the repository; the main FXTRACE form covers fees/applied rate.)

## Priority 11 — Multi-user production platform

Status: Not started. Authentication, business workspaces and membership/roles, cloud database with workspace-level isolation, secure document storage, backups, and a documented migration from IndexedDB. Until these exist, describe KAROBAR IQ as a **local, limited beta**, not a multi-user production SaaS.
