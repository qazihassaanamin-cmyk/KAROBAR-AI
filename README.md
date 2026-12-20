# KAROBAR IQ

**Business finance and operations management.**

KAROBAR IQ is a business finance and operations workspace for small businesses. It connects sales, stock, courier settlements, bank credits, expenses, cash planning, product profitability, and (for exporters) FX records using one shared business record.

On first launch, choose **Learn with a demo shop** or **Start my business**. The real workspace starts empty; the guided demos include fictional clothing and grocery retail records, not actual J. business data.

## Important limitations

This is not a bank, payment gateway, real courier/bank integration, lending or loan-approval platform, official credit-rating agency, tax-filing system, official ePRC issuer, or replacement for an accountant. Data entry and imports are manual/spreadsheet-based. The local workspace includes shared IndexedDB data, sales/inventory, imports/reconciliation, cash-flow planning, profitability analysis, an explainable readiness index, FXTRACE, the Command Centre and an optional Groq-backed Business Copilot. Browser storage does not synchronize automatically between devices. Cloud backup is paused for this release. Export and restore a local backup file to move between devices.

## Tech stack

Currently installed: React, TypeScript, Vite, Tailwind CSS, React Router, Lucide React, IndexedDB through `idb`, Zod, PapaParse, SheetJS Community Edition, Vitest, `dotenv` for the local server environment and `concurrently` for the development app/API processes. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Sales and inventory

The Dashboard and Sales & Inventory route are active. Products, customers, orders and invoices can be created and edited in the browser and saved to the shared IndexedDB data model. Stock reservation, dispatch, cancellation release, sellable returns and damaged returns follow source-keyed stock movements. Invoice creation does not change stock or mark an invoice paid; payments are recorded separately. Browser print/save as PDF uses the invoice print window.

## Product Catalogue and Purchasing

The **Product Catalogue** groups parent products and sellable variants. Each variant has its own unique SKU, optional separate barcode, price/cost, reorder point and stock by location. Search covers product names, SKUs and barcodes; duplicate barcodes are highlighted for review, and SKU labels can be printed. Cost history and location stock adjustments are available alongside the variant record.

The **Purchases** page supports supplier purchase orders, partial goods receipts, receipt discrepancies, damaged-stock quarantine, landed-cost allocation, supplier bills, supplier payments and purchase returns. Purchase orders change incoming quantity only; a goods receipt updates on-hand stock once. Linked bills, payments and landed-cost allocations do not post a second receipt. Inventory valuation uses moving weighted-average cost, and purchase cost entry is currently PKR-only. Create a supplier directly from Purchasing or through Khata & Aging; bill-payment allocation is available in Khata & Aging.

These are manual, browser-local workflows. Bulk catalogue import/mass edit and outgoing foreign-supplier remittance tracking are not implemented. Barcode labels contain the recorded identifier and do not claim regulatory barcode generation. IndexedDB migration and legacy-backup normalization preserve existing one-SKU products and historical sales links; see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/DATA_DICTIONARY.md`](docs/DATA_DICTIONARY.md) and [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md).

## Settlement Detective

Settlement Detective reads CSV and Excel imports through one shared preview workflow. It shows standard templates, mapping, accepted/rejected/duplicate rows, source provenance, sample and imported reconciliation records, and manual bank allocations. Uploaded financial files remain in the browser and are not sent to AI.

It also runs a **deterministic matching engine** (no AI): orders are matched to courier settlement lines by exact order ID → tracking number → consignment number → settlement reference, with amount-based candidates sent to a manual review queue and a configurable date tolerance. Only unique identifier matches are auto-confirmed; allocations never exceed a bank credit or a courier line (no over-allocation, no double counting, no cross-currency matching). Manual corrections require a reason and are written to an audit log.

Configurable **courier partners and effective-dated rate cards** (flat, weight, zone, COD flat/percent, return, fuel, remote, additional, tax) calculate expected courier fees and compare them with recorded actual fees to produce a fee and return variance report. A missing rate card is reported as unavailable — never zero. See [`docs/RECONCILIATION_RULES.md`](docs/RECONCILIATION_RULES.md) and [`docs/FINANCIAL_CALCULATIONS.md`](docs/FINANCIAL_CALCULATIONS.md).

## Khata, Aging & Recurring Obligations

The **Khata & Aging** page provides customer and supplier sub-ledgers (opening balance, invoices/bills, payments, credit/debit adjustments, running balance), partial payment allocation across multiple invoices/bills (over-allocation and duplicate posting are prevented), and due-date aging buckets (not yet due · 0–7 · 8–15 · 16–30 · 30+ days) with drill-down to the underlying records. Recurring obligations (rent, salaries, utilities, advertising, subscriptions, restocking) generate occurrences once per period into the Cash Flow Radar schedule. Cash Flow Radar adds a configurable minimum cash buffer, runway/lowest-balance alerts, and scenarios for delayed receivables, unexpected expenses and changed supplier payment dates. Balances are derived from existing records — nothing is duplicated. See [`docs/KHATA_AGING_RECURRING.md`](docs/KHATA_AGING_RECURRING.md).

## Exports

The **Exports** page downloads filtered **CSV or XLSX** reports from your saved records: orders, invoices, customer and supplier ledgers, receivables/payables aging, settlement discrepancies, courier fee variance, expenses, product profitability, inventory, stock movements, FXTRACE, audit history and the workspace backup. Filters cover date range, currency, status, customer, supplier, product and courier. Exports are read-only (records are never changed) and every cell is protected against spreadsheet formula injection. A JSON workspace backup/download is also available. See [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md) and [`docs/PRODUCTION_READINESS.md`](docs/PRODUCTION_READINESS.md) for the release report.

## Document Verification

The **Document Verification** page attaches receipts, supplier bills, purchases and payment documents to your records. Accepted files (JPG, JPEG, PNG, WebP, PDF, up to 10 MB, validated by type and content) are stored unchanged in IndexedDB; a document can be linked to an existing expense without duplicating it. Statuses are exactly `verified`, `needs_review` and `flagged`. Extraction only suggests values — a document is never verified automatically, and only a verified, user-confirmed document can post an expense. Every action is audited. See [`docs/RECEIPT_VERIFICATION.md`](docs/RECEIPT_VERIFICATION.md).

## Cash Flow Radar

Cash Flow Radar builds a daily 30-day forecast from your shared records, identifies actual opening cash versus expected obligations and estimated scenario costs, compares the normal and changed scenarios, and warns when projected cash falls below PKR 25,000 or below zero. Scenario edits are temporary and do not overwrite saved records. Forecasts are planning estimates, not live bank balances or guarantees.

Automated tests cover business rules and shared records. See [docs/TEST_PLAN.md](docs/TEST_PLAN.md) for the test coverage.

## Profitability Lab

Profitability Lab calculates product contribution, weighted sales-mix economics, break-even, target-profit units and margin of safety from shared product costs and fixed-expense records. Users can simulate product selection, prices, discounts, variable costs including explicit payment-fee assumptions, mix, monthly expenses, target profit and planned volume, then compare results with the baseline. Fee and discount assumptions default to zero; do not enter a fee twice if already included in another variable-cost field. What-if edits are not saved as business records; results are planning illustrations, not accounting statements.

It also shows **SKU unit economics**: per-SKU landed cost (purchase, import/procurement, inbound transport, storage, packaging, outbound shipping, delivery), COD/payment-processing fees, allocated return cost, net contribution, contribution and gross margin, sales quantity, and return rate (actual from recorded returns vs. estimated). Actual recorded costs are labelled separately from estimated/configured costs; a documented moving weighted-average inventory method is used; courier fees are not double-counted when delivery already includes them; and order-level fees can be allocated by quantity, revenue, equal share or not at all. See [`docs/FINANCIAL_CALCULATIONS.md`](docs/FINANCIAL_CALCULATIONS.md).

## Karobar Score

Karobar Score presents a record-based Business Readiness Index from settlement reconciliation, cash reserve strength, profitability, receivables health and financial record completeness. Missing categories remain unavailable and their weights are redistributed across valid categories; at least three categories are required to show an index. Every component shows its rules, evidence and practical next steps. It is not an official credit score or an eligibility prediction.

## FXTRACE

FXTRACE lets users manually create, review, edit and remove foreign invoice records using shared IndexedDB data. It supports USD, EUR, GBP and AED invoices, same-currency provider fees (plus optional platform/transfer/conversion/other fees), a provider-applied exchange rate, optional payout and PKR bank-credit details, a user-entered benchmark (with date/source), references, notes and manual ePRC status tracking. It calculates net payout, realized rate, benchmark value, benchmark-minus-actual difference and a fee total kept **separate** from the FX-rate effect against the benchmark. Partial payouts (multiple per invoice) and pooled payouts (one bank credit allocated across several invoices) are supported, with explicit currencies. Missing bank credit leaves the realized rate and difference unavailable rather than showing zero. It does not connect to a bank, provider or regulator; no rates are invented and documentation references are not issued ePRCs.

## Command Centre and Business Copilot

The home Dashboard includes the Command Centre, which derives settlement, forecast, profitability, readiness, dispatched-order, stock and FXTRACE summaries from the shared records. It links each summary to its source module and refreshes after shared snapshot writes and when the page regains focus. It displays saved-data sales/profit trends and rankings without storing duplicate dashboard figures.

Business Copilot is optional and runs on **Groq**. It is a read-only assistant: the user can ask a free-text question or ask for an explanation of a summary. The frontend calculates the figures itself (domain functions), builds a minimal anonymised summary, and sends the question plus that summary to `/api/copilot`; the server validates the payload and forwards it to Groq. Output is labelled AI-generated and cannot change records. No raw files, bank statements, customer contact details or documents are sent. The frontend and all non-AI features work without Copilot configuration.

## Setup

Requirements: Node.js LTS and Git. Clone the repository, open the project folder, and install packages:

```sh
npm install
npm run dev
```

For local Copilot, create the ignored `.env.local` from the template (`if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }` in PowerShell), then set `GROQ_API_KEY` (server-side only) and `GROQ_MODEL` (for example `openai/gpt-oss-120b`). Never use a `VITE_` variable for a secret. All other application features work even if the key is blank.

`npm run dev` starts Vite and the local API server together. Open the Vite address (normally `http://localhost:5173`) and keep the terminal running. To enable Copilot on Vercel, add `GROQ_API_KEY`, `GROQ_MODEL` and `COPILOT_ALLOWED_ORIGINS` (the exact deployed app origin) as server-only environment variables. Do not put the key in frontend code or expose it through `VITE_` variables. Copilot requests are sent to the configured provider only when a user asks a question or requests an explanation. There is no user sign-in yet; use deployment access controls before exposing the endpoint publicly.

## Vercel deployment preparation

The root [vercel.json](vercel.json) sets `npm run build`, the Vite output directory `dist`, and a single-page-app fallback to `index.html`. The `/api/copilot` handler is a separate Vercel Function at `api/copilot.js`; Vercel gives project files and functions precedence over rewrite rules. Confirm both a deep-linked app route and `GET /api/copilot` in a Vercel preview before promoting a deployment.

The application works without AI configuration. To enable the optional Copilot, set `GROQ_API_KEY`, `GROQ_MODEL` (for example `openai/gpt-oss-120b`) and `COPILOT_ALLOWED_ORIGINS` (the exact deployed origin) as server-side Vercel environment variables. Redeploy after changing environment variables. Never use `VITE_` for secrets. `GET /api/copilot` reports a health object (`available`, `provider`, `keyConfigured`, `modelConfigured`, `originAllowListConfigured`) without ever returning the key. There is no user sign-in yet, and Copilot's per-process rate limit is best-effort, so enable deployment access controls before making the endpoint public. No Vercel deployment has been performed from this workspace.

The current production dependency audit reports one high-severity advisory for `xlsx` (prototype pollution and regular-expression denial of service) and reports no available fix. Review the spreadsheet parsing risk and restrict access before accepting files from untrusted public users.

## Checks

```sh
npm run lint
npm run build
npm run test
```

The test command runs the Vitest suite and the Node Copilot API checks. Follow [docs/TEST_PLAN.md](docs/TEST_PLAN.md) for test coverage, the unresolved spreadsheet dependency advisory and checks that have not been verified.

## Project documentation

- [Product specification](docs/PRODUCT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data dictionary and sample values](docs/DATA_DICTIONARY.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Design research](docs/DESIGN_RESEARCH.md)
- [AI architecture](docs/AI_ARCHITECTURE.md)
- [AI rules](docs/AI_RULES.md)
- [Security and privacy](docs/SECURITY.md)
- [Test plan](docs/TEST_PLAN.md)
- [Import formats](docs/IMPORT_FORMATS.md)
- [Reconciliation rules](docs/RECONCILIATION_RULES.md)
- [Financial calculations](docs/FINANCIAL_CALCULATIONS.md)
- [Receipt & document verification](docs/RECEIPT_VERIFICATION.md)
- [Khata, aging & recurring obligations](docs/KHATA_AGING_RECURRING.md)
- [Roadmap](docs/ROADMAP.md)
- [Retail product specification](docs/RETAIL_PRODUCT_SPEC.md)
- [Shop data model and migration](docs/SHOP_DATA_MODEL.md)
- [End-to-end business flows](docs/END_TO_END_FLOWS.md)
- [Production readiness & release report](docs/PRODUCTION_READINESS.md)
- [Codebase audit](docs/CODEBASE_AUDIT.md)
- [Production readiness](docs/PRODUCTION_READINESS.md)
- [Changelog](docs/CHANGELOG.md)

The documentation covers the product, architecture, data and sample values, and the priority-based roadmap.


### Guided demo, accounting, and local backup

Returning demo users see the shop choices once per new browser tab. Choose a demo, start a real business, or continue your saved shop. Choose shop on Shop Overview opens the choices again. Switching a demo downloads the current records before replacement. Real businesses open directly and cannot be overwritten by the demo selector. Manage this workspace → Start over downloads a backup and, after confirmation, clears saved business records and returns to the welcome screen. Reset demo restores the original demo and returns to Shop Overview. Legacy demo names are cleaned without changing transaction records.

Choose **Learn with a demo shop** or **Start my business** on first launch. Demo records are fictional and separate from real records. In Settlement Detective, download the practice courier and bank Excel files and import them in that order. Both match the demo COD orders; differences are intentional practice cases. Barcode labels use internal SKUs; camera scanning requires HTTPS and camera permission.

Accounting lets users review and post balanced journals, reverse entries, and export reports. Review opening balances, missing costs, unsupported FX and ambiguous records before relying on reports. This is not an audited or tax-certified ledger.

**Cloud backup is locked for this release.** The Supabase integration code remains in the repository for future activation. No database setup or cloud credentials are needed. Use Manage this workspace → Export backup / Restore backup for private local files. The [cloud setup guide](docs/CLOUD_SETUP.md) is retained for a future release.

The **Kiryana / grocery shop** demo has 25 stocked pack-size grocery items, 14 buyers, 3 suppliers, 42 varied sales, customer credit and part payments, and four received supplier orders with linked bills and payments. Use the demo switch only while a demo is active. Packed quantities use whole units; loose weight selling, expiry-lot tracking and weighing-scale integration are not implemented.

### Voice entry (optional Groq)
In **Ask KAROBAR → Voice entry**, speak a product or invoice request in Urdu, Punjabi or English, review the transcript, then prepare and edit the fields. Confirm product and opening stock to save through the catalogue, or confirm an invoice draft to create an atomic order/invoice pair without moving stock or money. Select the buyer locally; invoice prices are always read from the catalogue, never invented by AI. A microphone requires HTTPS and permission. Typed and manual forms work without a voice API key.

On Vercel, configure server-only `GROQ_CRM_API_KEY` and `GROQ_WHISPER_MODEL=whisper-large-v3-turbo`. Legacy names `GROQ_VOICE_API_KEY` and `GROQ_VOICE_MODEL` are also accepted. Voice falls back to `GROQ_API_KEY`; existing chat prefers `GROQ_API_KEY` and can fall back to the CRM key. Keep `GROQ_MODEL` for chat and editable field extraction. Redeploy after changes. For development, use the same variables in `.env.local` and run `npm run dev`. Do not paste credentials in chat, GitHub, or VITE_ variables. Audio is transmitted to Groq after recording, and recording is capped at 30 seconds / 2 MB.

### First launch

A new browser shows two choices only: **Learn with a demo shop** or **Start my business**. The first opens a clothing or kiryana shop selector and starts the matching tutorial. The second creates an empty business; backup restore is available during setup. Existing workspaces reopen normally. Demo switching/resetting requires confirmation and restarts the tutorial; it does not replace a real business. Ask KAROBAR offers page-specific help and voice entry.

Both demos have 32 additional linked sales across several weeks, three additional received supplier orders, and paid expenses. Clothing includes eight practice courier settlements and eight bank rows. Document Verification → Practice files provides a real Excel workbook and matching PDF supplier bill, expense receipt and payment receipt; users can download or attach these for review without creating duplicate financial transactions.

### Direct voice, demo accounts and documents

POS has **Speak to sell**, which prepares editable cart items and checks quantities and current saved prices before adding them. Choose payment and post the sale normally. Catalogue and invoice screens have their own voice buttons; typed requests and manual entry remain available.

Fresh clothing and kiryana demos start with balanced posted journals (including opening cash/stock) and three linked PDF documents ready for review. Older demo shops can use **Load demo accounts** if they have not posted accounts, and **Load practice documents** without replacing existing records. The accounting review and journal tables use 12 rows per page; full filtered export and print remain available. Document changes require confirmation again. Record checks include missing, unreviewed and flagged documents. Karobar Score includes delivered COD orders as well as dispatched COD orders; original weights are unchanged.
