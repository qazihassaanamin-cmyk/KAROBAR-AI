# KAROBAR IQ — Retail Product Specification

**Status:** Product target and current implementation boundaries are tracked in `docs/ROADMAP.md`.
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

### Implemented and reusable (preserve)
- **Storage & Backup (`src/services/database.ts`, `backup.ts`):** Shared IndexedDB snapshot (44 stores) with Zod schema validation and JSON backup/restore.
- **Orders & Stock Lifecycle (`src/domain/sales.ts`, `salesRepository.ts`):** Idempotent `sourceKey` stock movements (reserve, dispatch, release, sellable return, damaged return, adjustment) and order→invoice separation.
- **Parent Catalogue & Purchasing (`src/domain/catalogue.ts`, `catalogueMigration.ts`, `purchasing.ts`; `catalogueRepository.ts`, `purchaseRepository.ts`):** Legacy one-SKU migration, parent products and SKU variants, per-location balances, purchase orders, partial receipts, damaged-stock quarantine, moving weighted-average cost, landed-cost allocation, supplier bills/payments and purchase returns.
- **Settlement Detective (`src/domain/matching.ts`, `settlement.ts`, `courierFees.ts`, `settlementRepository.ts`, `importService.ts`):** CSV/XLSX/XLS import with formula/macro rejection, deterministic order→courier→bank matching, manual allocations, audit log, and effective-dated courier rate cards.
- **Khata & Aging (`src/domain/khata.ts`, `recurring.ts`, `khataRepository.ts`):** Customer/supplier ledgers, partial payment allocations, due-date aging buckets, adjustments/reversals, and recurring obligation generation.
- **Cash Flow Radar (`src/domain/cashFlow.ts`):** 30-day daily forecast, minimum cash buffer, runway metrics, and non-destructive what-if scenarios.
- **Document Verification (`src/domain/documentVerification.ts`, `documentRepository.ts`):** JPG/JPEG/PNG/WebP/PDF binary blob storage, SHA-256 duplicate detection, human-confirmed statuses (`verified`, `needs_review`, `flagged`), and verified expense posting.
- **Profitability Lab & Karobar Score (`src/domain/profitability.ts`, `skuProfitability.ts`, `readinessScore.ts`):** Weighted contribution/break-even mix, SKU landed-cost economics, and explainable 5-pillar Business Readiness Index.
- **FXTRACE (`src/domain/fxtrace.ts`, `fxRepository.ts`):** USD/EUR/GBP/AED export invoices, fee-vs-spread separation, partial/pooled payouts, manual ePRC register.
- **Exports (`src/services/exportService.ts`, `ExportsPage.tsx`):** Filtered CSV/XLSX exports with spreadsheet formula-injection neutralization.
- **Groq Copilot (`server/copilot-core.mjs`, `server/copilot.mjs`, `api/copilot.js`):** Server-only `GROQ_API_KEY` + `GROQ_MODEL`, origin allowlist, rate limiting, and field-level health check.

### Outstanding target capabilities
  - Fast POS / cash register (barcode lookup, variant selector, split tenders, cash drawer sessions, cashier attribution, inspected exchanges/refunds).
  - Multi-channel unified order lifecycle (`pos`, `whatsapp`, `instagram`, `website`, `marketplace`, `cod`, `wholesale`, `export`).
  - Cycle counts, stock transfers, and stock-adjustment approvals.
  - Customer RFM segmentation and Product ABC (by revenue and contribution) / XYZ demand stability analytics.
  - Shop Overview dashboard (replaces Command Centre) with charts, rankings, filters, and drill-throughs; full UX/CSS redesign (`index.css`, `App.css`).
  - Multi-turn general + tool-backed AI assistant across all modules with draft previews and confirmation gates.
  - Bulk catalogue import/mass edit; current search and labels are manual UI workflows.
  - Outgoing foreign-supplier payment tracking and automatic linking of foreign remittances to purchases/landed costs.

Workstream C's automated checks pass (`npm test`, `npm run lint`, `npm run build`). The migration is covered against version-six IndexedDB and legacy backups; browser-based create/edit/receive/print review has not yet been performed. Purchase order and landed-cost entry is PKR-only.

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
