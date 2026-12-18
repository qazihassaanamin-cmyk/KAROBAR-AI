# KAROBAR IQ — Retail Product Specification

**Status:** Target specification. The source-verified implementation snapshot and remaining gaps are summarized below; this document is not a claim that every target capability is shipped.
**Primary context:** Pakistani retail shop with an in-store counter (POS), WhatsApp/Instagram/website/marketplace orders, Cash on Delivery (COD) couriers, local & foreign suppliers, and optional export receipts.
**Data privacy rule:** New customer workspaces start empty. Any worked example (*Nisa Apparel & Lifestyle* for retail acceptance tests, or *Ahsan Clothing Store* for legacy finance seed tests) is opt-in or test-only and never auto-loaded.

---

## 1. Product Principles

1. **One business, one connected record system:** POS sales, online/COD orders, purchases, receipts, inventory, Khata, reconciliation, profitability, cash flow, and FXTRACE share one IndexedDB snapshot (`karobar-iq`).
2. **Shop-first operations:** Catalogue, variants, purchasing, receiving, stock states, POS, orders, and returns are primary workflows; financial intelligence consumes those authoritative records.
3. **Exact SKU-level inventory:** Parent products group customer-facing families; sellable stock, barcodes, cost history, and reorder thresholds belong to child **ProductVariants** at specific **Locations**.
4. **Actual vs. expected vs. estimated:** Never blur recorded cash, expected courier/provider settlements, forecasts, modelled costs, or AI suggestions.
5. **Explainable numbers with drill-through:** Every KPI, chart, variance, and score links back to its source transactions.
6. **AI is optional:** Every operational and financial workflow works normally if Groq is disabled or unreachable.

---

## 2. Repository Audit Summary (Current vs. Target)

### Implemented foundations (preserve; not all are end-to-end complete)
- **Storage & Backup (`src/services/database.ts`, `backup.ts`):** Shared IndexedDB snapshot, schema version 8, Zod validation, JSON backup/restore, and an atomic internal pre-upgrade snapshot for every existing database upgrade. Empty workspace creation and opt-in sample data remain supported. Single-business and device-local.
- **Orders & Stock Lifecycle (`src/domain/sales.ts`, `salesRepository.ts`):** Shared order/invoice separation and source-keyed stock lifecycle operations. POS adds sale posting and sale-return records, but drawer accounting and complete original-sale refund/exchange workflows remain incomplete.
- **Parent Catalogue & Purchasing (`catalogue.ts`, `catalogueMigration.ts`, `purchasing.ts`, repositories):** Legacy migration, parent products, SKU variants, locations, balances, POs, partial receipts, discrepancy/quarantine tracking, moving weighted-average cost, landed-cost allocation, bills/payments and purchase returns. Catalogue UI supports parent metadata editing, exact barcode lookup, duplicate SKU/barcode reporting, label printing, and previewed CSV bulk edits to existing variants by SKU (no bulk product creation). Cycle-count/transfer/approval flows are not present; purchasing inputs are PKR-only.
- **Settlement Detective (`matching.ts`, `settlement.ts`, `courierFees.ts`, repositories/import):** CSV/XLSX/XLS preview/import, deterministic matching, review candidates, manual allocations/corrections and effective-dated courier rate cards. Full Nisa acceptance figures and browser workflows have not been verified.
- **Khata & Aging (`khata.ts`, `recurring.ts`, `khataRepository.ts`):** Customer/supplier subledgers, allocations, aging, adjustments and recurring obligation generation. Full currency-specific connected shop cash scheduling has not been demonstrated.
- **Cash Flow Radar (`cashFlow.ts`):** 30-day daily forecast, minimum buffer, runway and non-destructive scenarios, sourced from scheduled financial obligations. Automatic replacement/connection of POS, supplier, settlement and FX events is incomplete.
- **Document Verification (`documentVerification.ts`, `documentRepository.ts`):** Validated JPG/JPEG/PNG/WebP/PDF storage, duplicate checks and human-confirmed statuses. This is not proof of authenticity; integration into all purchase/payment entry points is incomplete.
- **Profitability & Karobar Score (`profitability.ts`, `skuProfitability.ts`, `readinessScore.ts`):** Planning calculations, SKU unit economics and explainable five-pillar index exist. The complete transaction-backed profit bridge and versioned score history are not established.
- **FXTRACE (`fxtrace.ts`, `fxRepository.ts`):** Incoming export invoices, fees/spread calculations, and partial/pooled payout support exist in the domain/repository. Outgoing foreign procurement/remittance linkage is missing; UI coverage for all payout structures is limited.
- **Exports (`exportService.ts`, `ExportsPage.tsx`):** Filtered CSV/XLSX reports with formula-injection neutralization exist. Variant/channel/POS-shift/segmentation report coverage is incomplete.
- **Groq Copilot (`server/copilot-core.mjs`, `server/copilot.mjs`, `api/copilot.js`):** Server-only configuration, health endpoint, validated bounded requests and grounded read-only single-turn Q&A. A global multi-turn assistant and action drafts are not implemented.

**Checks after the retail-model changes (2026-12-18):** `npm test` passed (209 Vitest tests / 16 files, plus 8 Node Copilot tests); `npm run lint` passed; the focused retail suite passed 14 tests. `npm run build` remains blocked by 20 TypeScript errors in `src/tests/posRepository.test.ts`, not in the retail files changed here. Browser, responsive/accessibility, and deployed Vercel checks were not run.

### Remaining target capabilities and verification
- Complete POS tender controls, customer selection/creation, cashier attribution, drawer expected-cash/variance, receipt persistence and original-sale-linked refunds/exchanges.
- Complete channel-aware order lifecycle and inventory reservation/dispatch/exception UI; add cycle counts, transfers and adjustment approvals.
- Add customer RFM and product ABC-by-revenue, ABC-by-contribution and history-gated XYZ segmentation, plus SKU-level velocity/cover and drill-throughs.
- Finish Shop Overview location/category controls, category performance, exact SKU rankings and source-level drill-throughs; manually verify UX at required viewports.
- Connect actual/expected cash events, supplier obligations, returns, FX and profit calculations without double counting; add outgoing foreign supplier payment tracking.
- Add multi-turn general/business AI, typed deterministic tools, contextual access and validated user-approved draft actions.
- Add bulk catalogue creation/import and broaden export coverage. Existing-variant CSV mass edits are implemented; cycle-count/transfer and approval flows remain outstanding.
- Verify the full Nisa Apparel acceptance fixture, browser flows and deployed Vercel behavior before calling the product release-ready.

---

## 3. Core Retail Modules (Target Behavior)

The target requirements below are not all implemented. Workstream C's current catalogue and purchasing scope is documented above and in `docs/ARCHITECTURE.md`; remaining target capabilities must not be presented as working until implemented and tested.

1. **Shop Overview (`/`):** Business/location selector, date range (`today`, `yesterday`, `7d`, `30d`, `mtd`, `prev_month`, `custom`), channel/category filters, period comparison, quick actions; KPIs (Net Sales, Gross Profit, Operating Profit/Contribution, Orders/Units, AOV, Returns); charts (Sales & Profit trend, Channel mix, Top Products ranked separately by units/revenue/contribution, Category performance, Stock health); operational attention panels with direct drill-throughs.
2. **Products & SKU Catalogue:** Parent product family + variant matrix (size/colour/material/pack), unique SKU enforcement, separate barcode with duplicate detection, cost history, reorder points, preferred supplier, barcode label print, archive instead of destructive delete.
3. **Purchases & Suppliers:** Supplier directory, PO drafting, partial receipts/discrepancies, GRNs, supplier bill matching (never double-increasing stock), freight/customs/insurance landed-cost allocation, purchase returns, and velocity-based reorder suggestions.
4. **Inventory Management:** Per-variant stock by location (`on_hand`, `reserved`, `available = on_hand - reserved`, `incoming`, `in_transit`, `damaged_quarantined`, `returned_awaiting_inspection`), ledger movements, cycle counts, transfers, days of cover, dead stock, and moving weighted-average valuation.
5. **POS & Sales Channels:** Fast counter checkout with keyboard-wedge barcode scan, split tenders (cash/card/wallet/bank/credit), cash-drawer float/close variance, atomic sale posting, channel-aware fulfilment lifecycle (`draft -> confirmed -> picking -> packed -> dispatched -> delivered -> completed` plus exception states), and inspected returns/exchanges.
6. **Customer & Product Segmentation:** Transparent, configurable RFM (excluding insufficient history from "at risk") + separate customer balance aging; ABC by net revenue, ABC by contribution, XYZ demand stability (only with adequate weekly history), velocity, and stockout risk.
7. **Connected Finance:** Cash Flow Radar (30/60/90-day horizons, shop inflows/outflows, zero double counting), Profitability Lab (gross → contribution → operating profit bridge, coverage % when costs incomplete), Settlement Detective & Courier Fees, Khata & Aging, Receipt Verification, FXTRACE (incoming export receipts + outgoing import payments linked to landed cost), Karobar Score (versioned), and filtered CSV/XLSX Exports.
