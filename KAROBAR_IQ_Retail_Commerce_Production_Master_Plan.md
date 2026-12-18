# KAROBAR IQ
## Retail Commerce, Business Intelligence & Financial Operations — Master Product and Build Specification

**Document purpose:** Single source of truth for the existing KAROBAR IQ application, the required shop-first product experience, advanced financial modules, embedded AI, end-to-end data connections, implementation instructions for Kilo Code, and practical acceptance tests.

**Current codebase:** Existing React + TypeScript + Vite application. Preserve and improve it; do not recreate it.

**Primary business context:** Pakistani retail shop with a physical counter, WhatsApp/Instagram sales, online prepaid orders, Cash on Delivery, local suppliers, imported stock, and occasional export receipts.

**Important:** The worked business scenario in this document is a test fixture for development and acceptance testing. It must never be silently loaded into a real customer workspace. New customer workspaces start empty.

---

# 1. What KAROBAR IQ must become

KAROBAR IQ is a connected retail operations and financial intelligence platform. Its centre of gravity is the shop: products, variants, SKUs, suppliers, purchases, stock, POS sales, online orders, customers, returns and staff activity. Finance is not a separate calculator bolted onto the shop. Every sale, purchase, return, payment, courier deduction, receipt and supplier obligation must feed the relevant inventory, profit, ledger and cash-flow views.

A shop owner should be able to open one system and understand:

- What sold today, this week and this month?
- How much was sold before discounts, how much was returned, and what is net sales?
- What is gross profit, contribution and operating profit, and how reliable is each figure?
- Which product family and exact SKU sold the most units?
- Which SKU produced the most revenue, the most total contribution, and the best contribution per unit? These are different rankings and must be shown separately.
- Which sizes, colours and variants are running low?
- How many days will current stock last at the recent sales rate?
- What should be reordered, from whom, in what quantity, and how much cash will that tie up?
- Which supplier bills and customer invoices are due or overdue?
- How much COD money should couriers pay, how much did they report, and how much reached the bank?
- Which courier partner or fee type is reducing margins?
- How much cash is available, what obligations are coming, and when might cash become tight?
- Which customer groups are buying repeatedly, becoming inactive or responding to promotions?
- What is the real landed cost and margin of each SKU after purchase, freight, packaging, discounts, payment fees, delivery and returns?
- What foreign-currency fees and conversion spread affected an import payment or an export payout?
- What should the owner investigate today?

The product should feel like a carefully designed commercial retail platform, not a generic financial dashboard or AI-generated admin template.

## 1.1 Product principles

1. **One business, one connected record system.** Do not create separate versions of a sale for POS, inventory, reports, courier reconciliation and profitability.
2. **Shop-first.** The product catalogue, inventory, purchases and sales are first-class workflows. Cash flow and finance consume those records.
3. **Exact SKU-level stock.** A parent product is not a stock unit. Each colour/size/pack variant has its own SKU, barcode and inventory balance.
4. **Actual versus expected versus estimated.** Never blur recorded cash, an expected settlement, a forecast, a modelled cost or an AI suggestion.
5. **AI across the product, not AI instead of the product.** AI helps users understand, search, prepare and improve work. Normal business functions must still work when AI is disabled or unavailable.
6. **Explainable numbers.** Users can open a profit, cash, stock or settlement result and inspect the source transactions and calculation.
7. **No decorative features.** Every button, filter, chart, import, export and action must work end to end.
8. **Professional readability.** Make common work quick, legible and calm. Dense records belong in well-designed tables; high-level trends belong in charts; forms should be short and contextual.
9. **Build on the real repository.** Audit and extend existing features. Do not rewrite working modules just to create a cleaner-looking architecture.

---

# 2. Current repository baseline — what Kilo must preserve and improve

The latest uploaded repository already contains substantial working code. Its own `docs/PRODUCTION_READINESS.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md` and `docs/CODEBASE_AUDIT.md` report the following baseline.

## 2.1 Existing capabilities reported by the repository

- React, TypeScript and Vite application with a shared IndexedDB business snapshot.
- Business onboarding and an empty new workspace; an optional sample business is separated from customer data.
- Products, customers, orders, stock lifecycle, invoices and payment records.
- CSV, XLSX and XLS parsing, mapping, preview, validation and duplicate handling for the currently supported import flows.
- Deterministic order-to-courier-to-bank reconciliation, allocation review and match audit records.
- Courier partner profiles and configurable rate cards with expected-versus-actual fee variance.
- Cash Flow Radar with a 30-day forecast, recurring obligations, cash-buffer and runway calculations, and scenario changes.
- Customer and supplier Khata, payment allocation and aging buckets.
- Receipt/document attachment and human-confirmed statuses (`verified`, `needs_review`, `flagged`).
- Profitability Lab with weighted contribution, break-even, SKU landed-cost and margin calculations.
- Karobar Score as an explainable, record-based business readiness indicator.
- FXTRACE with explicit currencies, foreign fees, benchmark comparisons and partial/pooled payout data structures.
- CSV/XLSX exports and JSON workspace backup/restore.
- Groq Copilot integration using `GROQ_API_KEY` and `GROQ_MODEL` on the server side.

The repository's December 18, 2026 production-readiness document reports successful lint, 146 Vitest tests, 8 Node Copilot tests and a production build. It also reports that the Vercel deployment smoke test was not yet verified. Treat these as repository-reported results and re-run them on the current working copy before relying on them.

## 2.2 Important gaps for the shop-first product

The current product model is a simple product/SKU record. It does not yet provide a complete parent-product plus variant matrix for size/colour/pack, with each variant owning its own SKU, barcode, cost and stock.

The inspected Sales & Inventory screen is primarily a catalogue/order/invoice interface. The full retail workflow still needs to be designed and connected:

- Purchase orders, partial supplier receipts and goods-received notes.
- Supplier invoice matching to purchase orders and received stock.
- A fast POS/cash-register screen with cart, barcode lookup, split tenders and cash-drawer close.
- Variant-level stock, inventory locations and transfer workflow.
- Cycle counts and stock adjustment approvals.
- Unified in-store, WhatsApp/Instagram, website/manual and COD order channels.
- Customer RFM segmentation and product ABC/XYZ segmentation.
- Shop-first reporting for sales, profit, top products, category/channel performance and inventory cover.

The current home screen is named Command Centre and has some useful connected summaries, but it is not yet a full retail owner's dashboard. Replace its product-facing name and layout with **Shop Overview** or **Business Overview**. Do not use phase-based naming.

The existing CSS also contains presentation problems that must be corrected, including a narrow fixed `#root` width, centered page-level text, oversized default headings, small labels/table text in some modules, and a purple accent inherited from the starter theme. Rework the design system rather than making small cosmetic patches.

## 2.3 Baseline rule

The new specification is additive. If a feature above is already implemented and tests pass, retain it and improve its usability or integration. Kilo must not duplicate the data model, create a second reconciliation engine, or rebuild the existing Groq endpoint without first proving the current implementation needs it.

---

# 3. The shop operating model

KAROBAR IQ should support a retailer that sells from multiple channels, even if it begins with one physical shop and one stock room.

## 3.1 Sales channels

Support at least:

- In-store POS.
- WhatsApp/manual order.
- Instagram/manual order.
- Website/e-commerce order.
- Marketplace order entered or imported by the user.
- Cash on Delivery (COD) courier order.
- Wholesale/B2B order.
- Export order, where applicable.

An order has one source channel, one fulfilment workflow and one or more payment/settlement records. A sale must not be duplicated when an invoice, courier settlement or payment record is attached to it.

## 3.2 Product catalogue: parent product and variants

Use a parent product record for the customer-facing item and child variant records for each sellable stock unit.

**Parent product fields:** product name, description, category, brand, supplier/default vendor, product images, tags, active status, season/collection, warranty/return policy where relevant.

**Variant fields:** variant ID, parent product ID, display name, attributes such as size/colour/material/pack size, unique SKU, optional barcode/GTIN, selling price, cost method reference, weight, dimensions if needed, tax category/manual rate where configured, reorder point, preferred supplier, active status.

Every physical stock balance belongs to a variant at a location. Never store stock only at the parent product level when variants exist.

A barcode and an SKU are different identifiers. The SKU is the shop's internal stock code; a barcode is a scannable identifier. A variant can have both. SKU uniqueness must be enforced within the business; barcode duplication should be detected and resolved.

## 3.3 Locations and stock states

Support a simple single-location setup first but model stock by location so another shop, warehouse or stock room can be added later.

For each variant and location, track:

- On hand.
- Reserved/committed.
- Available to sell.
- Incoming on purchase orders.
- In transit between locations.
- Damaged/quarantined.
- Returned awaiting inspection.

Core formula:

`Available to sell = sellable on-hand - reserved quantity`.

Do not count damaged or quarantined stock as sellable. Do not count incoming stock as available until received and confirmed.

Every stock change must be a movement with a source: purchase receipt, sale dispatch, POS sale, customer return, supplier return, transfer, count correction, damage/write-off or approved adjustment.

## 3.4 Purchase-to-stock workflow

Support:

1. Create supplier profile.
2. Draft purchase order.
3. Add variants and ordered quantities.
4. Record expected prices, discounts, shipping and other acquisition costs.
5. Submit/order the purchase.
6. Receive all or part of the shipment.
7. Compare received quantities with ordered quantities.
8. Record shortages, excess, damaged units or substitutions.
9. Create or attach supplier invoice.
10. Compare invoice values with purchase order and receipt.
11. Allocate landed costs.
12. Create the supplier payable.
13. Record full or partial payment.
14. Update inventory valuation and supplier Khata once, not twice.

A purchase order does not increase on-hand stock. A goods receipt does. A supplier bill does not create a second receipt if it is linked to the same goods receipt.

## 3.5 POS / cash register workflow

The POS should be optimized for fast counter service.

- Large product search and barcode input.
- Category and favourite-product shortcuts.
- Variant selection before adding to cart.
- Clear availability and stock warning.
- Cart with editable quantity, price override if permitted, discount and note.
- Customer lookup or quick customer creation.
- Payment methods: cash, card/manual terminal record, bank transfer, mobile wallet, gift/store credit if supported, split tender and unpaid/credit sale where allowed.
- Configurable tax/charges, clearly identified as manually configured unless an official integration exists.
- Receipt/invoice preview and print.
- Refund and exchange workflow linked to the original sale.
- Cash drawer session opening float, cash-in/out, expected closing, counted closing and variance.
- Staff/cashier attribution.

Posting a POS sale is one transaction: create sale + lines + payment/tender records + stock movements + invoice/receipt reference + audit entry. If any required part fails, the operation must not leave partially posted financial or stock records.

## 3.6 Orders and fulfilment

Use a shared order lifecycle, with channel-specific details:

`draft → confirmed → picking → packed → dispatched/handed_over → delivered → completed`.

Exception states include `cancelled`, `failed_delivery`, `returned_to_sender`, `partially_returned` and `on_hold`.

For COD, the customer payment is not cash received by the shop. It is expected from the courier after delivery and fee deduction. Track customer-paid-to-courier, courier-reported settlement and actual bank credit as distinct events.

---

# 4. Main modules and what a professional version must do

## 4.1 Shop Overview (home screen)

Replace the current generic Command Centre presentation with a shop-first overview. It should be the best-organized screen in the product.

### Header controls

- Business/location selector.
- Date range: today, yesterday, 7 days, 30 days, month to date, previous month, custom range.
- Channel filter.
- Category/product filter where appropriate.
- Compare with previous period.
- Search and quick actions: New Sale, Add Product, Receive Stock, Create Purchase Order, Record Expense, Import Data.

### First row: business performance

Show a small number of meaningful KPI summaries:

- Net sales.
- Gross profit.
- Operating profit or contribution, with calculation basis visible.
- Orders/transactions and units sold.
- Average order value.
- Return/refund amount.

Each metric must support period comparison and a detail link. Do not show profit if cost data is incomplete without clearly marking the basis and missing coverage.

### Main charts

1. **Sales and profit trend:** daily net sales and gross/contribution profit over the chosen period. Use a readable two-series chart with a tooltip and date-range filter.
2. **Sales by channel:** POS, WhatsApp/Instagram, web/marketplace, COD, wholesale/export where relevant.
3. **Top products:** rank separately by units sold, net revenue and total contribution. Do not collapse these into one ambiguous “best product”.
4. **Category performance:** net sales, units, contribution and margin by category.
5. **Stock health:** stock value, low-stock count, stockout risk, aged/slow-moving stock, days of inventory remaining.

### Operational panels

- Low-stock and reorder suggestions.
- Top-selling SKU and fast-moving variants.
- Highest-contribution SKU.
- Courier settlement discrepancies and fee leakage.
- Receivables due/overdue and supplier payables.
- Upcoming recurring bills and cash-buffer warning.
- FX payouts awaiting bank credit or supplier remittance due.
- Receipts needing review.
- Recent operational activity and audit events.

### Drill-through behavior

Every chart segment, KPI, top-product row and warning should open a filtered view of the underlying records. A number with no path to its source is not useful.

## 4.2 Products and SKU Catalogue

- Parent products and variant matrix.
- Category, brand, season, supplier, tags and images.
- Size, colour, style, material, pack, unit, weight and barcode attributes.
- SKU uniqueness checks and barcode scan/search.
- Selling price, purchase cost and cost-history.
- Variant-level physical, reserved, available and incoming stock.
- Reorder point and preferred supplier per variant.
- Bulk create/edit/import/export.
- Barcode label print layout.
- Product archive rather than destructive deletion when referenced by transactions.
- Price history and product cost history.

A product with four sizes and two colours may have eight variant SKUs. Sales, returns, costs and stock must use the exact variant.

## 4.3 Purchases and suppliers

- Supplier directory and contacts.
- Purchase order creation/editing.
- Partial receipts and receiving discrepancies.
- Goods-received notes.
- Supplier invoice attachment and matching.
- Purchase returns and supplier credit notes.
- Supplier payment and partial payment.
- Purchase cost, freight, import duty/customs, insurance and inbound handling.
- Allocation of landed cost to received units by value, quantity, weight or a user-selected rule.
- Supplier lead time and purchase history.
- Suggested reorder quantity from average sales, lead time, safety stock and pending incoming stock.

## 4.4 Inventory management

- Per-variant stock by location.
- Stock ledger with opening balance, received, sold, reserved, released, returned, damaged, adjusted and transferred quantities.
- Stock count sessions and cycle counts.
- Variance reports between expected and counted stock.
- Stock transfers with dispatched/in-transit/received states.
- Low stock and stockout forecast.
- Days of cover and sell-through rate.
- Aged inventory and dead-stock detection.
- Stock valuation by the documented moving weighted-average method already used by the current repository, unless a later reviewed design changes it.
- Negative stock prevention by default; allow an explicit manager override only if a real shop workflow requires it, and log it.

## 4.5 POS and sales

- Fast counter checkout.
- Barcode scanner support through keyboard-wedge input and optional device camera where browser permissions permit.
- Cash/card/wallet/bank-transfer/split tender.
- Discounts and returns.
- Customer profile and order history.
- Cash drawer opening/closing and cash variance.
- Receipts and invoice print.
- Sales by cashier, date, shift, channel, location, product, SKU and category.
- Refunds linked to original order/payment.
- Exchange workflow: returned variant is received and inspected; replacement variant is issued; price difference is collected or refunded.

## 4.6 Customer profiles and segmentation

Build customer segmentation into the sales and customer experience, not as a disconnected analytics page.

### RFM segmentation

Calculate Recency, Frequency and Monetary value over a selectable period (default 90 days) from completed sales, net of returns/refunds.

Suggested understandable segments:

- Champions / VIP.
- Loyal regulars.
- Potential loyal customers.
- New customers.
- Need attention / at risk.
- Dormant / win-back.
- No usable purchase history.

Document the score and configurable cutoffs. Do not label a customer “at risk” when there is insufficient purchase history.

### Useful customer analytics

- New versus returning buyers.
- Repeat purchase rate.
- Average order value.
- Purchase frequency.
- Monetary spend over selected period.
- Recency since last completed purchase.
- Top categories/brands bought.
- Discount dependency.
- Refund/return frequency.
- Outstanding customer balance and aging.

### AI assistance

AI can summarize why a segment changed, draft a customer follow-up, suggest a back-in-stock message, or help create a filtered customer list. It must not send marketing messages without an explicit send action and user review.

## 4.7 Product segmentation and merchandising analytics

Provide separate, clearly defined views:

- **ABC by net revenue:** cumulative share of net sales by SKU or product family. Typical configurable bands: A accounts for the first ~80%, B the next ~15%, C the remaining ~5%. Make the method and period visible.
- **ABC by contribution:** an alternative ranking by contribution; do not call it the same metric as revenue ABC.
- **XYZ demand stability:** classify demand by variation across comparable weeks only when enough history exists; show insufficient history otherwise.
- **Fast-moving:** high recent units sold / sales velocity.
- **Slow-moving:** low or zero sales over a configurable period.
- **High-margin / low-margin:** based on complete cost data.
- **High-return:** unusually high return rate.
- **Stockout risk:** days of cover below supplier lead time plus safety buffer.

Segmentation is for prioritization, not an unexplained grade. Each label needs a formula, data window and drill-through.

## 4.8 Settlement Detective and courier fee variance

Keep the current deterministic reconciliation engine and extend its usability.

Compare order → courier dispatch/delivery/settlement → bank credit. Match on order ID, tracking number, consignment number, settlement reference, amount, currency, courier and configurable date tolerance.

Support many-to-many settlement allocations, partial payments, combined settlements, duplicate detection, missing payouts, returned parcels, failed delivery and manual review.

Use exact matching rules and confidence classes. Amount/date coincidence alone must not auto-confirm an ambiguous match.

Courier rate cards must support effective dates and configured shipping, zone, weight, COD flat/percentage, return, fuel, remote-area, handling and tax/service fees. Compare expected with actual. Missing rate configuration is “not calculable”, not zero.

Every discrepancy opens its source rows, matching rationale, allocation amount, remaining balance and correction history.

## 4.9 Receipts and source-document verification

Preserve the existing document workflow and make it part of purchase and expense operations.

- Attach supplier invoices, receipts, courier statements, payment confirmation and expense evidence.
- Suggest vendor/date/reference/currency/subtotal/tax/fees/total/line items when extraction is available.
- User confirms values before they are posted.
- Statuses: `verified`, `needs_review`, `flagged`.
- Detect duplicate reference/file, missing data, line-total mismatch and currency inconsistency.
- Keep the original document and edit history.

OCR can accelerate data entry, but is not the authority for ledger posting.

## 4.10 Customer and supplier Khata

Preserve the current customer/supplier sub-ledger and connect it to orders, invoices, purchase bills and cash flow.

- Opening balances.
- Invoices and supplier bills.
- Full/partial payments.
- Payment allocation across multiple invoices/bills.
- Credit/debit adjustments.
- Running balance.
- Due date and aging: not yet due, 0–7, 8–15, 16–30, 30+ days overdue.
- Separate currency balances; never sum USD and PKR without an explicit conversion and displayed rate.

## 4.11 Cash Flow Radar — make it shop-aware

Cash Flow Radar must consume shop activity rather than remain a generic list of expenses.

### Inflows

- POS cash receipts.
- Card/wallet/bank settlements and expected provider payout dates.
- COD courier settlements after expected fee deductions.
- Wholesale customer receivables.
- Export/foreign-currency payouts from FXTRACE.
- Other dated receivables.

### Outflows

- Supplier invoices and purchase-order deposits.
- Local and foreign supplier payments.
- Import freight/customs/insurance.
- Rent, salaries, utilities, internet and subscriptions.
- Advertising spend.
- Recurring bills.
- Refunds and chargebacks.
- Courier and payment fees.
- Inventory reorder commitments.
- Loan/instalment obligations where entered by the user.

### Views

- Daily forecast, 30/60/90-day horizon.
- Opening actual cash.
- Confirmed/recorded expected receipts.
- Probable but not confirmed receipts.
- Planned outgoing obligations.
- Projected closing cash.
- Lowest projected balance and date.
- Cash buffer threshold.
- Runway days under an explicit average-burn method.
- Cash requirements for stock reorders.

### Scenarios

- Delay COD payout 3/7/14 days.
- Delay a card/wallet payout.
- Delay or reduce wholesale receivable.
- Add an unplanned expense.
- Increase advertising budget.
- Move supplier payment date.
- Add a new purchase order or restocking plan.
- Change forecast sales assumptions.

Show baseline and scenario side by side. Scenario edits must not silently change saved financial records.

### No double counting

If a scheduled COD payout is replaced by an actual bank credit, the forecast must remove the expected item and include the actual item once. Supplier bill, purchase order, payment and recurring obligation links must identify the same economic obligation and must not count it multiple times. Sales revenue is not automatically cash if payment is deferred or the courier has not paid.

## 4.12 Profitability Lab — real shop economics

Retain weighted contribution and break-even calculations, then build more detailed profit views:

- Gross merchandise sales.
- Discounts.
- Returns/refunds.
- Net sales.
- Cost of goods sold by actual inventory cost method.
- Gross profit and gross margin.
- Packaging and order-level fulfilment costs.
- Courier and payment fees.
- Return handling and damaged-stock write-offs.
- Contribution and contribution margin.
- Fixed operating expenses.
- Operating profit and operating margin.
- Profit by product family, SKU, size, colour, channel, location and customer segment.
- Contribution per unit and total contribution.
- Break-even, target profit and scenario comparisons.

Keep actual costs distinct from assumptions. If cost records are incomplete, show the coverage percentage and do not pretend the margin is exact.

## 4.13 FXTRACE — connect foreign trade to the shop

Expand FXTRACE to cover both:

**Incoming foreign customer/platform receipts:** export invoice → platform fee → net payout → provider-applied rate → expected PKR → Pakistani bank credit → realized rate and FX spread.

**Outgoing foreign supplier/import payments:** supplier invoice → amount due in foreign currency → transfer/platform fee → conversion rate → Pakistani bank debit → customs/freight/insurance → landed cost allocated to received SKUs.

Support multiple invoices in one payment and multiple/partial payments against one invoice. Maintain currency-specific ledgers. Store user-provided rates and sources; do not invent exchange rates.

Keep separate:
- Foreign-currency service/provider fees.
- PKR transfer fee if separate.
- Conversion-rate difference versus the user's benchmark.
- Customs, freight, insurance and other landed acquisition costs.

The app may store an ePRC reference and status supplied by the user; it must not claim to issue an official document.

FXTRACE must connect directly to Cash Flow Radar, customer/supplier ledgers, purchase orders, sales invoices and SKU landed costs.

## 4.14 Karobar Score

Keep the existing explainable index, but make it relevant to the shop and label it clearly as KAROBAR IQ's internal business-health/readiness indicator, not an official credit rating. Show component evidence, unavailable data and recommendations. It must never claim loan eligibility.

Potential shop-aware indicators can include:
- Financial record completeness.
- Settlement accuracy and overdue payout value.
- Cash buffer/runway.
- SKU contribution and margin coverage.
- Stock health/stockout exposure.
- Receivables/payables discipline.

If the scoring weights change, document and version the methodology. Do not change a user's historical score explanation without recording the scoring version.

## 4.15 Reports and exports

Provide usable CSV/XLSX exports for sales, POS shifts, products/variants, inventory history, purchase orders, goods receipts, supplier bills, customers, segments, invoices, payment allocation, receivables/payables aging, courier settlements, fee variance, receipts, expenses, cash flow, SKU profit, FXTRACE and audit history.

Filters should include date, location, channel, category, brand, product, SKU, customer, supplier, courier and status where relevant. Export column names must be documented and consistent with imports. Prevent spreadsheet formula injection.

---

# 5. AI should be integrated throughout KAROBAR IQ

The current Groq Copilot is useful as a starting point, but the new requirement is broader: one assistant that can converse generally and understand the shop's data when the question is about the user's business.

## 5.1 Two understanding modes, one assistant

**General assistant mode:** Answer ordinary questions on writing, explanations, planning, learning, brainstorming, summarising, calculations and other general topics. It should feel like a normal conversational AI assistant, not a four-topic help widget. It can maintain conversation history and understand follow-up questions. Do not claim live web research unless a search tool has actually been connected.

**Business-aware mode:** When a question refers to the business, fetch the relevant records through application services, run exact calculations in KAROBAR IQ's deterministic domain functions, and provide a concise source-backed context to the model. It can answer questions like “Which SKU gave me the most contribution?”, “Why did cash fall?”, “Which supplier is overdue?” or “Which courier deducted more than the agreed rate?”

The assistant should infer the mode from the question and allow the user to switch explicitly.

## 5.2 AI in every major module

- **Shop Overview:** natural-language morning summary, explain changed KPIs, highlight unusual sales or cash movement, answer “what needs attention today?”
- **Products/SKUs:** create a draft product/variant from text, suggest categories/tags, explain price/margin, identify duplicate SKU/barcode, draft a product description.
- **Purchases:** summarize supplier quote differences, draft a purchase order, recommend reorder quantities from sales velocity/lead time/safety stock, explain landed-cost changes.
- **Inventory:** explain stock variance, prioritize cycle counts, identify slow-moving/aged stock, forecast stockout risks.
- **POS/Sales:** natural-language product lookup, explain order status, suggest related items, summarize cashier shift. AI cannot silently apply a discount or change a payment.
- **Customers/Segmentation:** explain RFM segments, highlight customers becoming inactive, draft personalized but reviewable messages, identify category affinities.
- **Settlement Detective:** explain a discrepancy, summarize evidence and propose match candidates. The deterministic engine—not the model—confirms allocations.
- **Courier Fees:** explain repeated fee variance by partner/service/zone and quantify known margin impact.
- **Receipts:** assist with extraction and categorization, but require human confirmation before ledger posting.
- **Khata:** summarize overdue accounts, draft collection reminders and supplier payment plans.
- **Cash Flow:** explain the forecast, create named what-if scenarios, identify the event causing the lowest balance, compare restocking with the minimum cash buffer.
- **Profitability:** explain SKU unit economics, highlight margin leaks, simulate price/cost/mix changes, recommend what to investigate.
- **FXTRACE:** explain platform fees versus conversion spread, compare payout paths and show how imported costs flow into SKU landed cost.
- **Reports:** create a narrative summary of a selected report and answer follow-up questions using that report's underlying records.

## 5.3 AI actions

AI can prepare useful drafts, not just text:
- Draft a purchase order.
- Draft a product or variant.
- Prepare a stock-count task list.
- Prepare a reconciliation review queue.
- Draft a customer reminder.
- Draft an expense category suggestion.
- Create a named cash-flow scenario.
- Prepare a filtered report/export definition.

Show a preview of any structured change. The user approves before it becomes a business record. Actions that post money, alter stock, issue invoices/refunds, allocate settlements, or affect customer/supplier balances require explicit confirmation and an audit record.

## 5.4 AI must be optional

Every core business feature works without AI:

- Manual product creation works.
- POS and orders work.
- Inventory movements work.
- Import/export works.
- Settlement matching works.
- Cash forecast works.
- Profit calculations work.
- Khata and aging work.
- FXTRACE works.
- Receipt verification works manually.

If Groq is unavailable, the app shows a clear AI-unavailable state, but it does not disable buttons or routes unrelated to AI. Financial calculations must never depend on model output.

## 5.5 Groq integration

Use the Groq integration already present in the latest repository. Do not blindly replace it. Verify the actual server code and `.env.example` first.

Expected server-only configuration:

- `GROQ_API_KEY`
- `GROQ_MODEL`
- `COPILOT_ALLOWED_ORIGINS` where required by the current handler/deployment design.

The model ID must be configured, not guessed in browser code. Groq exposes an OpenAI-compatible chat-completions interface; the request must still specify the chosen model. Keep the API key on the server and never in `VITE_*` variables.

For business questions, use a small set of typed application tools such as:
- `get_sales_summary(dateRange, filters)`
- `get_top_products(metric, dateRange, filters)`
- `get_sku_profitability(skuIds, dateRange)`
- `get_stock_position(skuIds, locationId)`
- `get_reorder_suggestions(locationId)`
- `get_customer_segments(dateRange)`
- `get_receivables_aging(filters)`
- `get_payables_aging(filters)`
- `get_settlement_issues(filters)`
- `get_courier_fee_variance(filters)`
- `get_cash_forecast(horizon, scenarioId)`
- `get_fx_payout_summary(filters)`
- `get_document_review_queue(filters)`

These functions must call existing repositories/domain logic and return typed, minimal results. Do not send the entire IndexedDB snapshot or raw uploaded file to the model.

A general question should not be forced into business context. A business question should not be answered from model memory when current workspace records are required.

---

# 6. UI/UX: redesign for readability and professional retail operations

The current visual layer needs a meaningful redesign, not another colour patch.

## 6.1 Overall direction

Create a calm, modern retail-finance interface inspired by the clarity and operational depth of leading retail POS and commerce products. Do not copy their exact branding or screens.

Suggested visual character:
- Light neutral application canvas.
- White or near-white content surfaces.
- Deep charcoal text for strong readability.
- One restrained brand accent (forest/teal or deep blue-green).
- Green only for positive states, amber for attention, red for errors or risk, neutral grey for ordinary metadata.
- Very limited shadows and borders.
- Clear spacing and alignment.
- Tabular numerals for money and quantities.
- A restrained dark mode only if it can be fully supported and tested; do not let operating-system dark mode create an accidental half-dark interface.

## 6.2 Typography and readability

- Body copy: 14–16 px minimum on desktop.
- Table content: normally 13–14 px, with clear line height.
- Form labels: 13–14 px.
- Secondary metadata: do not drop below 12 px for important operational information.
- Page title: approximately 26–32 px, not a giant centred hero heading.
- Section title: approximately 18–22 px.
- KPI values: 24–30 px depending on space.
- Use readable line length and left-aligned content.
- Use consistent font weights; do not make every label uppercase and tiny.

## 6.3 Layout

- Remove the narrow fixed centered `#root` layout.
- Use the available desktop width with a sensible max content width (roughly 1440–1600 px for wide dashboards) and responsive gutters.
- Persistent left navigation on wide screens; collapsible sidebar or practical mobile navigation on smaller screens.
- A consistent top bar with page title, workspace/location, date/filter context, global search and quick action menu.
- Main content should be left aligned, not globally centered.
- Use two-column workspaces for POS and detail editing where helpful.
- Use full-width data tables for records; allow mobile table cards or controlled horizontal scroll where appropriate.

## 6.4 Dashboard design

The Shop Overview should have a strong hierarchy:
1. Business name, selected location, date range and quick actions.
2. Net sales, gross profit, operating profit, orders and average order value.
3. Sales/profit trend chart.
4. Top products by units, net revenue and contribution.
5. Sales channel and category mix.
6. Stock health and reorder list.
7. Cash-flow outlook and obligations.
8. Courier settlement and fee issues.
9. Customer segment/retention insight.
10. AI insight panel with explicit source links.

Do not cram 15 identical cards into the first row. Allow the owner to scan the most important information in a few seconds and drill into detail.

## 6.5 Tables and forms

- Tables need aligned columns, sticky headings where helpful, sortable fields, filters, search, pagination and a clear no-results state.
- Keep money columns right-aligned and consistently formatted.
- Do not make every row a coloured card.
- Forms should group related fields, use sensible defaults, show inline validation, preserve user input on error and provide save/cancel feedback.
- Use drawers or detail pages for complex records instead of giant modals.
- Use confirmation for destructive or financially consequential operations.

## 6.6 Interaction quality

Every control must have a defined action. Provide clear hover, pressed, focus, disabled, loading, success and error states. Keyboard navigation and focus visibility must work. Use touch targets with adequate size and spacing. Charts need labels, tooltips and a table or accessible equivalent. Respect reduced-motion preferences.

## 6.7 Responsive acceptance widths

Verify 320, 360, 390, 430, 768, 1024, 1280 and 1440 px. The product must remain usable on a small phone, not merely shrink the desktop screen.

---

# 7. One extensive, connected retail example

This worked example is the acceptance dataset for the shop workflows. It intentionally connects products, variants, purchases, stock, sales, customer/supplier ledgers, receipts, settlements, cash flow, profit, segmentation and FXTRACE.

**Example business:** Nisa Apparel & Lifestyle (illustrative test business; never auto-loaded into a real customer account).  
**Base currency:** PKR.  
**Reporting window:** 1–15 December 2026.  
**Cash-flow snapshot:** 15 December 2026.

## 7.1 Catalogue and variant SKUs

| Parent product | SKU | Variant | Selling price | Moving-average landed cost | Packaging | Reorder level |
|---|---|---|---:|---:|---:|---:|
| Classic Cotton Shirt | CS-BLK-M | Black / Medium | 2,500 | 1,250 | 80 | 12 |
| Classic Cotton Shirt | CS-BLK-L | Black / Large | 2,500 | 1,250 | 80 | 12 |
| Classic Cotton Shirt | CS-WHT-M | White / Medium | 2,500 | 1,250 | 80 | 12 |
| Classic Cotton Shirt | CS-WHT-L | White / Large | 2,500 | 1,250 | 80 | 12 |
| Everyday Chino | TR-NVY-32 | Navy / 32 | 3,500 | 1,850 | 90 | 10 |
| Everyday Chino | TR-NVY-34 | Navy / 34 | 3,500 | 1,850 | 90 | 10 |
| Winter Jacket | JK-BLK-M | Black / Medium | 6,000 | 3,158 | 120 | 8 |
| Winter Jacket | JK-BLK-L | Black / Large | 6,000 | 3,158 | 120 | 8 |

A product family is shown once in the catalogue; each size/colour variant has its own SKU, stock and sales history.

## 7.2 Opening stock, receipts, sales and closing stock

| Product family | Opening sellable units | Units received | Gross units sold/dispatched | Sellable returns | Damaged/write-off | Closing sellable units |
|---|---:|---:|---:|---:|---:|---:|
| Classic Cotton Shirt | 75 | 65 | 56 | 1 | 2 | 83 |
| Everyday Chino | 38 | 20 | 25 | 0 | 0 | 33 |
| Winter Jacket | 22 | 50 | 15 | 0 | 0 | 57 |
| **Total** | **135** | **135** | **96** | **1** | **2** | **173** |

The formula is opening + received − sold + sellable returns − damaged/write-off. Two damaged shirts are removed from sellable inventory and recorded as a write-off. They are not silently included as available stock.

### Variant-level movement detail

| SKU | Opening | Received | Sold | Return to sellable | Damaged/write-off | Closing sellable |
|---|---:|---:|---:|---:|---:|---:|
| CS-BLK-M | 30 | 20 | 18 | 0 | 1 | 31 |
| CS-BLK-L | 20 | 15 | 14 | 1 | 1 | 21 |
| CS-WHT-M | 15 | 20 | 13 | 0 | 0 | 22 |
| CS-WHT-L | 10 | 10 | 11 | 0 | 0 | 9 |
| TR-NVY-32 | 20 | 10 | 14 | 0 | 0 | 16 |
| TR-NVY-34 | 18 | 10 | 11 | 0 | 0 | 17 |
| JK-BLK-M | 12 | 27 | 8 | 0 | 0 | 31 |
| JK-BLK-L | 10 | 23 | 7 | 0 | 0 | 26 |

CS-WHT-L is below its reorder level (9 on hand against a level of 12) and must show in the reorder list. Sales velocity over the chosen period is 11 units / 15 days = 0.73 units/day; estimated cover is about 12.3 days. It is an estimate based on this short window, not a promise.

## 7.3 Purchase orders and supplier records

### Local supplier receipt

Supplier: **Bismillah Textiles**. Purchase order: **LPO-014**. Goods received on 2 December.

| Item | Quantity received | Unit landed cost | Extended amount |
|---|---:|---:|---:|
| Classic Cotton Shirt variants | 65 | 1,250 | 81,250 |
| Everyday Chino variants | 20 | 1,850 | 37,000 |
| **Total supplier bill** | **85** | | **118,250** |

The supplier bill is PKR 118,250. Payments already allocated total PKR 73,250, leaving **PKR 45,000 payable**, due 19 December. The goods receipt increases stock once; the supplier bill creates the payable but must not increase stock a second time.

### Imported stock receipt

Supplier: **Global Outerwear Trading**. Foreign invoice: **GOT-500**. Goods received on 5 December.

- 50 Winter Jackets.
- Goods invoice: USD 500 (USD 10 per jacket).
- Transfer fee: USD 5.
- Principal conversion: PKR 141,500 at PKR 283/USD.
- Fee conversion: PKR 1,400 at the recorded fee conversion rate of PKR 280/USD.
- Total expected bank debit for principal plus fee: PKR 142,900.
- Customs and inbound freight: PKR 15,000.
- Total landed batch cost: PKR 157,900.
- Landed unit cost: PKR 3,158 per jacket.

The cost allocation is 50 jackets × PKR 3,158 = PKR 157,900. The supplier transfer is scheduled for 3 January and freight/customs payment for 5 January. The goods may be recorded as received while the supplier payable remains outstanding, provided the receiving and payable records are linked.

## 7.4 Sales by channel

Reporting window: 1–15 December.

| Channel | Gross merchandise sales | Discounts | Returns/refunds | Net sales |
|---|---:|---:|---:|---:|
| In-store POS | 167,000 | 3,500 | 2,500 | 161,000 |
| Instagram/WhatsApp prepaid | 85,000 | 3,500 | 0 | 81,500 |
| COD courier orders | 65,500 | 1,500 | 0 | 64,000 |
| **Total** | **317,500** | **8,500** | **2,500** | **306,500** |

### Product-family sales

| Product | Gross units sold | Gross sales | Discounts | Refunds | Net sales |
|---|---:|---:|---:|---:|---:|
| Classic Cotton Shirt | 56 | 140,000 | 3,000 | 2,500 | 134,500 |
| Everyday Chino | 25 | 87,500 | 2,500 | 0 | 85,000 |
| Winter Jacket | 15 | 90,000 | 3,000 | 0 | 87,000 |
| **Total** | **96** | **317,500** | **8,500** | **2,500** | **306,500** |

There are 42 POS transactions, 18 prepaid online orders and 12 COD orders in the reporting window. The four COD records below are a subset of the 12 COD orders; other COD orders remain in the full sales totals.

## 7.5 Four-order courier reconciliation example

| Order | Items | Customer amount after order discount | Expected courier fee | Expected net payout | Courier-reported net |
|---|---|---:|---:|---:|---:|
| O-101 | 2 Classic Cotton Shirts | 5,000 | 250 | 4,750 | 4,750 |
| O-102 | 1 shirt + 1 chino | 6,000 | 300 | 5,700 | 5,500 |
| O-103 | 2 Winter Jackets | 12,000 | 400 | 11,600 | 11,600 |
| O-104 | 1 Chino after PKR 500 discount | 3,000 | 250 | 2,750 | 2,750 |
| **Total** | | **26,000** | **1,200** | **24,800** | **24,600** |

The courier has deducted PKR 1,400 in total rather than the configured expected PKR 1,200. O-102 has an unexplained additional PKR 200 deduction.

Bank credits:

| Bank reference | Amount | Allocation |
|---|---:|---|
| B-201 | 10,250 | O-101 PKR 4,750 + O-102 PKR 5,500 |
| B-202 | 14,100 | O-103 PKR 11,600 + O-104 partial PKR 2,500 |
| **Total bank received** | **24,350** | |

Outstanding bank credit: O-104 remaining PKR 250. Reconciliation result:

- Expected payout: PKR 24,800.
- Courier reported: PKR 24,600.
- Bank received: PKR 24,350.
- Courier fee variance: PKR 200.
- Bank settlement outstanding: PKR 250.
- Total gap from expected payout to bank: PKR 450.

The PKR 200 courier deduction and the PKR 250 bank-pending amount are separate stages. Never count either twice. The disputed PKR 200 is not a guaranteed receivable.

## 7.6 Profit and SKU economics

### Net sales and inventory cost

| Metric | Calculation | Amount |
|---|---|---:|
| Gross merchandise sales | Sum of pre-discount item sales | 317,500 |
| Discounts | Recorded discounts | (8,500) |
| Returns/refunds | One shirt returned | (2,500) |
| **Net sales** | 317,500 − 8,500 − 2,500 | **306,500** |
| Shirt COGS | 55 net sold shirts × 1,250 | 68,750 |
| Chino COGS | 25 × 1,850 | 46,250 |
| Jacket COGS | 15 × 3,158 | 47,370 |
| **Total COGS** | | **162,370** |
| **Gross profit** | 306,500 − 162,370 | **144,130** |
| **Gross margin** | 144,130 ÷ 306,500 | **47.0%** |

### Other variable selling costs

| Cost | Amount |
|---|---:|
| Packaging: 56 shirts × 80 + 25 chinos × 90 + 15 jackets × 120 | 8,530 |
| Courier/shipping costs across channels (COD actual 1,400 + other online 5,300) | 6,700 |
| Payment-processing costs | 1,850 |
| Return handling | 350 |
| **Total additional variable cost** | **17,430** |

Contribution = net sales − COGS − additional variable selling costs = **PKR 126,700**. Contribution margin = 126,700 ÷ 306,500 = **41.34%**.

### Product contribution allocation

Direct product costs are calculated first. Shared courier/payment/return costs of PKR 8,900 are allocated by net sales value for this report. The allocation rule is displayed and can be changed by an authorized user for a what-if report.

| Product | Net sales | COGS | Packaging | Shared cost allocation | Total contribution (approx.) |
|---|---:|---:|---:|---:|---:|
| Classic Cotton Shirt | 134,500 | 68,750 | 4,480 | 3,906 | 57,364 |
| Everyday Chino | 85,000 | 46,250 | 2,250 | 2,468 | 34,032 |
| Winter Jacket | 87,000 | 47,370 | 1,800 | 2,526 | 35,304 |
| **Total** | **306,500** | **162,370** | **8,530** | **8,900** | **126,700** |

The shirt family is the top seller by units (56), net revenue (PKR 134,500) and total contribution (about PKR 57,364). The jacket has the highest contribution per retained unit (about PKR 2,354 under this allocation), while the shirt's total contribution is highest because volume is larger. The dashboard must show these as separate rankings.

### Operating profit

| Expense | Amount |
|---|---:|
| Rent | 30,000 |
| Salaries | 45,000 |
| Utilities | 8,000 |
| Internet | 2,000 |
| Marketing | 15,000 |
| **Fixed operating expenses** | **100,000** |
| Damaged stock write-off: 2 shirts × PKR 1,250 | 2,500 |

Operating profit = contribution PKR 126,700 − fixed expenses PKR 100,000 − damaged inventory write-off PKR 2,500 = **PKR 24,200**. Operating margin = approximately **7.90%**. Clearly show the write-off separately so the user understands the profit bridge.

### Closing stock valuation

| Product | Closing sellable units | Unit moving-average cost | Closing stock value |
|---|---:|---:|---:|
| Shirts | 83 | 1,250 | 103,750 |
| Chinos | 33 | 1,850 | 61,050 |
| Jackets | 57 | 3,158 | 180,006 |
| **Total** | **173** | | **344,806** |

The two written-off damaged shirts are not included in sellable closing stock. Their PKR 2,500 cost is recorded as inventory loss.

## 7.7 Customer and supplier Khata

### Customer balances as of 15 December

| Customer | Record | Due date | Original amount | Paid | Outstanding | Status |
|---|---|---|---:|---:|---:|---|
| Ayesha Boutique | Wholesale invoice from prior period | 18 Dec | 25,000 | 0 | 25,000 | Not yet due |
| Noor Studio | Invoice from prior period | 5 Dec | 18,000 | 10,000 | 8,000 | 10 days overdue: 8–15 bucket |
| **Total PKR receivables** | | | | | **33,000** | |

These opening receivables are separate from the 1–15 December retail sales summary. The courier's unpaid settlement is a courier receivable, not a second customer invoice.

### Supplier balances

| Supplier | Bill | Currency | Paid | Outstanding | Due |
|---|---|---|---:|---:|---|
| Bismillah Textiles | LPO-014 supplier bill | PKR | 73,250 | 45,000 | 19 Dec |
| Global Outerwear Trading | GOT-500 | USD | 0 | 500 | 3 Jan |

Do not add USD 500 to PKR 45,000. Show separate currency balances and an optional PKR planning conversion based on the explicitly entered rate.

## 7.8 RFM customer segmentation

Use 90 days ending 15 December. The following records illustrate transparent segment outcomes:

| Customer | Last purchase | Orders in 90 days | Spend in 90 days | Segment | Reason |
|---|---|---:|---:|---|---|
| Hira | 10 Dec | 6 | 52,000 | Champion/VIP | Recent, frequent and high monetary value |
| Ayesha Boutique | 30 Nov | 4 | 74,000 | Loyal/high value | Repeat wholesale buyer; current balance shown separately |
| Maha | 12 Dec | 1 | 4,500 | New | First recorded purchase in the period |
| Noor Studio | 25 Oct | 3 | 35,000 | At risk | Previously frequent, but no recent purchase; balance separately overdue |
| Sana | 10 Sep | 5 historical | 29,000 | Dormant/win-back | No purchase inside the recent activity window |

RFM thresholds must be configurable and visible. The segment is a decision aid, not a personal attribute or a guarantee of future behaviour. Customer balance status remains a separate dimension from marketing segment.

## 7.9 Product segmentation

The Shop Overview should show product-family rankings from the figures above. The deeper product segmentation view calculates ABC by variant SKU over the chosen period and can separately calculate ABC by net revenue and ABC by contribution. XYZ demand stability requires enough comparable weekly history; if only 15 days exist, it must show “not enough history” rather than inventing a grade.

Example product insights:

- Classic Cotton Shirt: top family by units and net revenue.
- CS-WHT-L: reorder attention because closing stock is 9 against reorder level 12.
- Winter Jacket: highest estimated contribution per unit in this reporting allocation.
- Variants with low/zero sell-through should be reviewed before purchasing more.

## 7.10 Receipt/document review

Attach supplier invoice `BT-INV-118250` to LPO-014. It shows 65 shirts and 20 chinos with a total of PKR 118,250. Once quantities and totals are checked by a staff member, the document can be `verified` and linked to the supplier bill without creating a duplicate bill or stock receipt.

Attach courier statement `CPS-DEC-04` to the four-order settlement batch. Because O-102 has a PKR 200 discrepancy, the statement/batch remains `needs_review` until the fee is investigated. A receipt image or PDF alone must not automatically prove authenticity or settlement.

## 7.11 FXTRACE and shop connection

### Incoming export payout

Export invoice `EX-204` is a separate international customer sale, not included in the PKR domestic retail channel totals above.

- Gross invoice: USD 1,000.
- Provider fee: USD 25.
- Net payout: USD 975.
- Expected PKR credit from provider advice: PKR 270,000 on 22 December.
- User benchmark: PKR 280/USD.
- Benchmark value of net payout: PKR 273,000.
- Indicative difference: PKR 3,000.

Until the bank credit is recorded, the realised bank rate remains pending. If the bank later credits exactly PKR 270,000, the realized rate is 270,000 ÷ 975 = **PKR 276.92/USD**, and the actual benchmark difference is PKR 3,000. The cash forecast may include the expected PKR 270,000 once; after the bank credit is imported and matched, replace the expected event with the actual credit.

### Outgoing import payment

GOT-500 purchases 50 jackets for USD 500. The provider transfer fee is USD 5. Principal converts at the recorded PKR 283/USD = PKR 141,500. The USD 5 fee is converted at PKR 280/USD = PKR 1,400. Total planned bank debit is PKR 142,900. Customs/inbound freight is PKR 15,000. Total landed batch cost is PKR 157,900 or PKR 3,158 per jacket. The product cost history, purchase record, stock receipt, FXTRACE record, supplier payable and cash-flow event all point to the same underlying import transaction.

## 7.12 Cash Flow Radar — connected shop forecast

Snapshot: 15 December 2026. Actual opening cash and bank: **PKR 450,000**. This balance already includes all historical sales receipts and prior completed bank credits.

### Future receipts

| Date | Source | Amount | Classification |
|---|---|---:|---|
| 16 Dec | Remaining bank settlement for O-104 | 250 | Expected courier/bank credit |
| 18 Dec | Ayesha Boutique opening receivable | 25,000 | Expected customer receipt |
| 22 Dec | EX-204 export payout | 270,000 | Expected foreign payout converted to PKR |
| **Total future receipts** | | **295,250** | |

### Future outflows

| Date | Source | Amount PKR | Classification |
|---|---|---:|---|
| 19 Dec | Bismillah Textiles payable | 45,000 | Supplier obligation |
| 20 Dec | Salaries | 35,000 | Recurring obligation |
| 22 Dec | Rent | 30,000 | Recurring obligation |
| 25 Dec | Utilities + internet | 10,000 | Recurring obligations |
| 28 Dec | Marketing | 15,000 | Planned expense |
| 30 Dec | New stock deposit | 20,000 | Purchase commitment |
| 3 Jan | GOT-500 principal and transfer fee | 142,900 | FXTRACE-linked supplier payment |
| 5 Jan | Import freight/customs | 15,000 | Import landed-cost obligation |
| **Total future outflows** | | **312,900** | |

Baseline closing balance = 450,000 + 295,250 − 312,900 = **PKR 432,350**.

Configure a minimum cash buffer of PKR 200,000. The baseline remains above the buffer.

### Stress scenario

- Delay the EX-204 expected PKR 270,000 payout beyond the forecast horizon.
- Add an unexpected PKR 30,000 shop equipment repair on 22 December.
- Keep all other events unchanged.

Stress closing balance = 432,350 − 270,000 − 30,000 = **PKR 132,350**. The forecast crosses the PKR 200,000 minimum cash buffer around the 3 January foreign supplier payment. The chart and event list must show exactly why.

Do not add the 1–15 December sales again as future receipts. They are already reflected in the 15 December opening balance. Do not count the foreign payout twice after it becomes an actual bank credit. The disputed courier fee of PKR 200 is not a guaranteed receipt; only the separately pending PKR 250 can be scheduled as expected bank credit in this example.

## 7.13 What the Shop Overview should show from this example

- Net sales: PKR 306,500.
- Gross profit: PKR 144,130; gross margin about 47.0%.
- Contribution: PKR 126,700; contribution margin about 41.34%.
- Operating profit: PKR 24,200 after PKR 100,000 fixed expense and PKR 2,500 inventory write-off.
- Gross units sold/dispatched: 96; sellable units after one return: 95.
- Top family by units/net revenue/total contribution: Classic Cotton Shirt.
- Highest contribution per retained unit: Winter Jacket under this cost allocation.
- Closing sellable stock: 173 units; stock value PKR 344,806.
- One low-stock variant: CS-WHT-L, 9 units versus reorder level 12.
- Four-order COD batch: PKR 200 courier fee variance and PKR 250 bank outstanding; total gap PKR 450.
- Customer receivables: PKR 33,000, with PKR 8,000 overdue 8–15 days.
- Local supplier payable: PKR 45,000; foreign supplier payable: USD 500 shown separately.
- Baseline forecast close: PKR 432,350; stress forecast close: PKR 132,350.
- FXTRACE incoming payout: expected PKR 270,000 for USD 975 net; indicative/actual spread depends on the final credited amount.
- FXTRACE outgoing purchase: landed cost PKR 157,900 for 50 jackets.

The Overview charts should use this data directly from saved records and domain calculations. No chart value may be hardcoded in the dashboard component.

---

# 8. Shared architecture and end-to-end data connections

## 8.1 Core entities to support

Keep and evolve the existing data types. The target model should cover:

- Business, Workspace, Member, Role, Location.
- Product, ProductVariant, SKU, Barcode, Category, Brand, Tag, PriceHistory, CostHistory.
- Supplier, PurchaseOrder, PurchaseOrderLine, GoodsReceipt, GoodsReceiptLine, SupplierBill, SupplierPayment, SupplierCredit.
- StockBalance, StockMovement, StockCount, StockCountLine, StockTransfer, StockTransferLine.
- Customer, CustomerAddress, CustomerSegmentSnapshot or computed segment result.
- Sale, SaleLine, SalesOrder, OrderLine, Fulfilment, Shipment, Return, Refund, Exchange.
- POSSession, CashDrawerMovement, Tender, PaymentRecord, Invoice, InvoiceLine, CreditNote.
- CourierPartner, CourierRateCard, CourierDispatch, CourierSettlementBatch, CourierSettlementLine, BankTransaction, BankAllocation, MatchAuditEvent.
- Expense, RecurringObligation, Receivable, Payable, PaymentAllocation.
- SourceDocument, ReceiptExtraction, DocumentVerificationEvent.
- FxInvoice, FxPayout, FxFee, FxAllocation, FxBankCredit/Debit, FxRateObservation, PRCReference.
- CashFlowScenario, ForecastEvent, AuditEvent, ImportBatch, ExportJob.

Use stable unique IDs. Keep source references and cross-links explicit. Use a business/workspace ID for all tenant-owned records when cloud multi-user support is introduced.

## 8.2 Transaction boundaries

High-integrity actions must update related records atomically or use a recoverable posting workflow:

- Posting a POS sale: sale + lines + tender(s) + inventory movements + customer ledger where applicable + invoice/receipt reference.
- Receiving a purchase: goods receipt + stock movements + cost updates; supplier bill is linked, not a duplicate receipt.
- Posting a customer return: return record + refund/credit + restock or quarantine movement + margin reversal.
- Allocating a courier bank credit: bank allocation + settlement remaining balance + match audit.
- Recording a foreign supplier payment: FX record + bank debit + payable allocation + cash-flow event + landed cost linkage where applicable.

Prevent partial success. A retry must not create duplicate sales, payments, receipts or stock movements.

## 8.3 One source of truth per business event

The source transaction is authoritative; module views are derived from it.

- Sales feed revenue, units, customer frequency, stock movements and expected payment events.
- Purchase receipts feed on-hand inventory and moving-average costs.
- Supplier bills feed payables, not stock receipts.
- Customer invoices feed receivables, not cash received.
- Payments and bank credits feed cash actuals only when recorded/confirmed.
- Courier reports feed expected settlement and fee variance.
- Bank allocation links actual bank credit to one or more settlement records.
- Returns update refund, net sales, inventory disposition, COGS reversal and return cost.
- FXTRACE outgoing import payments feed payable and cashflow; import landed costs feed SKU cost history.
- FXTRACE inbound payouts feed expected/actual foreign receipt and the cash forecast exactly once.

## 8.4 Keep domain logic outside the UI

Use pure or repository-backed services for:
- Sales analytics.
- SKU inventory balances.
- Moving weighted-average costs.
- RFM segmentation.
- ABC/XYZ product segmentation.
- Reconciliation matching.
- Courier fee variance.
- Receivable/payable aging.
- Cash-flow forecast.
- Profit calculations.
- FX calculations.
- Dashboard summaries.

React components should display results and collect user inputs. Do not duplicate calculations in multiple pages.

## 8.5 Data migration

The current app stores records in IndexedDB. Before changing product schema from one Product record per SKU to parent Product + ProductVariant, write a migration:

- Existing Product rows become a parent product plus one variant, or an equivalent compatible representation.
- Preserve current SKU, cost, price, stock and reorder values.
- Preserve order-line references to old product IDs by a migration map.
- Recalculate balances from stock movements where available; otherwise retain current verified quantity and create a documented opening movement.
- Validate the migrated backup before committing it.
- Allow backup export before migration and provide a rollback plan.

Do not wipe the existing IndexedDB store to simplify the schema change.

---

# 9. AI application architecture and user experience

## 9.1 Global assistant surface

Provide a persistent “Ask KAROBAR” assistant entry in the application header and a contextual assistant on each module. Both should share one conversation thread model with business and page context.

The assistant should support:
- New conversation.
- Recent conversations.
- Follow-up questions.
- General/business mode.
- Clear context indicator (for example “Using Shop Overview data, 1–15 Dec”).
- Source links on business answers.
- Copy answer.
- Regenerate when appropriate.
- Stop generating.
- Feedback/report incorrect answer.
- Suggested prompts relevant to the current page.

## 9.2 Context and tools

The model should not receive a complete database dump. Use typed tools with limited parameters and typed return values. For business questions, the application runs actual calculations first and returns the relevant result with IDs/links to records. For a general question, do not send private workspace context unnecessarily.

## 9.3 AI should not invent data

For workspace answers, every factual number should be returned from a domain tool or an explicit record. If the records do not support an answer, say what is missing. The model may explain and summarize; the app owns the calculation.

## 9.4 Action workflow

For an AI-prepared action:
1. Parse user intent.
2. Gather needed data.
3. Prepare a structured draft.
4. Validate it using existing application validators.
5. Show a human-readable preview.
6. User edits or approves.
7. Execute through the normal service/repository.
8. Record audit event and show result.

No AI action should bypass the ordinary validation or data-integrity service.

## 9.5 If AI is turned off

A setting can disable AI globally or per user. The app must still have full normal functionality. Hide or disable only AI-specific controls; never disable POS, inventory, reconciliation, cashflow, reports or ledgers because the AI provider is missing. Manual import mapping, manual receipt review, deterministic matching and regular reports remain available.

---

# 10. Workstreams for Kilo Code

Do not use old numbered phase language. The following are independent, ordered workstreams. Complete and verify one before beginning a dependent workstream, but keep the overall roadmap priority-based.

## Workstream A — Repository audit and product/document alignment

**Kilo prompt:**

```text
You are taking over the existing KAROBAR IQ React + TypeScript + Vite application. Do not create a new app and do not delete working code.

Read the existing README and docs, inspect the actual routes, pages, repositories, data models, IndexedDB schema, domain calculations, imports, exports, Groq endpoint, Vercel configuration and tests.

Read this Retail Commerce & Financial Operations master specification. Compare every requested capability with the actual implementation.

Create docs/RETAIL_PRODUCT_SPEC.md, docs/SHOP_DATA_MODEL.md, docs/END_TO_END_FLOWS.md, docs/AI_PRODUCT_SPEC.md, docs/UX_REDESIGN_SPEC.md and update docs/ROADMAP.md.

Record what is implemented and tested, present but incomplete, missing, or broken. In particular verify the product/SKU model, purchase receiving, POS, sales channels, stock movements, returns, customer/product segmentation, shop analytics, cashflow, FXTRACE, reconciliation and Groq Copilot.

Do not assume the old roadmap status is accurate without inspecting the source. Preserve the actual Git remote. Do not change business logic in this workstream.

Run the existing lint, tests and build if dependencies are installed. Record exact output. First return a plain-language report and a proposed minimal file-change plan. Wait for approval before implementation.
```

**Acceptance checklist:**

- [ ] Read all existing product and technical documents.
- [ ] Inspected actual source code for every module.
- [ ] Inspected existing data schema and migration needs.
- [ ] Verified current Groq API variables and route.
- [ ] Verified current Git remote and did not change it.
- [ ] Documented missing variant/SKU support.
- [ ] Documented missing POS and purchase receiving workflows.
- [ ] Documented segmentation and dashboard gaps.
- [ ] Documented which finance features already exist and must be reused.
- [ ] Created the required updated documents.
- [ ] Recorded real test/build results, not assumptions.
- [ ] No application logic was changed during audit.

## Workstream B — UX redesign and Shop Overview

**Kilo prompt:**

```text
Redesign the KAROBAR IQ interface using docs/UX_REDESIGN_SPEC.md. Preserve routes and working features while replacing the weak visual system.

The current CSS has a narrow fixed centered root, global center alignment, overly large default headings, tiny operational text and a purple starter accent. Fix the design foundations rather than patching each page separately.

Build a clear left navigation, consistent top bar, readable typography, spacious but efficient content layout, restrained professional colour system, consistent tables/forms, polished empty/loading/error states and responsive navigation.

Rename the home view to Shop Overview. Build its layout from real shared selectors/domain calculations: KPIs for net sales, gross profit, operating profit/contribution, orders/transactions, AOV and returns; daily sales/profit chart; product rankings by units, revenue and contribution; category/channel mix; stock alerts/cover; cash forecast; receivables/payables; settlement/fee issues; FX and receipt attention items.

Never hardcode the example numbers into the dashboard. Every chart must be generated from data and filter selections. Every KPI and chart segment must link to the source view.

Use readable text sizes and left alignment. Test every target viewport. Do not redesign the domain logic or create duplicate calculations. Show the visual plan and affected files before making broad changes.
```

**Acceptance checklist:**

- [ ] Main content uses available width; no 1126px centered fixed frame.
- [ ] Left navigation and top bar work at desktop and mobile sizes.
- [ ] Typography is readable; body 14–16 px, table 13–14 px, labels generally 12–14 px.
- [ ] No giant centered page-title treatment.
- [ ] Colour contrast is good; accents/status colours have consistent meaning.
- [ ] Sales and profit trend chart uses selected date range.
- [ ] Top products rank separately by units, revenue and contribution.
- [ ] Channel/category views are based on saved sales data.
- [ ] Stock/low-stock panel links to exact variant.
- [ ] Cash/settlement/receivable/payable panels link to exact source records.
- [ ] Empty workspace dashboard is genuinely empty and useful.
- [ ] No fake chart, sample KPI or dead button.
- [ ] Layout checked at 320, 360, 390, 430, 768, 1024, 1280 and 1440 px.

## Workstream C — Parent products, variants, SKU catalogue and purchases

**Kilo prompt:**

```text
Upgrade the existing product and supplier model to support retail parent products and stock-bearing variants. Inspect current repositories and create a safe IndexedDB migration before changing the schema.

A parent product can have variants by size, colour, style, pack or material. Each sellable variant owns a unique SKU, optional barcode, selling price, cost history, weight, reorder point and inventory balance by location.

Add category/brand/vendor/tags/images, bulk import/edit, barcode lookup and print labels where practical. Enforce unique SKU within a business and identify duplicate barcodes.

Add suppliers, purchase orders, purchase-order lines, partial receipts, goods-received notes, receiving discrepancies, supplier bills, supplier payments, purchase returns and landed-cost allocations. A purchase order does not increase on-hand stock; a goods receipt does. A supplier bill linked to a receipt must not create a duplicate stock increase.

Use the moving weighted-average costing method already documented unless you find a tested reason to change it. Keep current one-SKU Product records and linked order history through migration. Create backups and migration tests. Do not wipe IndexedDB.

Add usable UI to create/edit parent products and variant matrices, receive purchase orders, inspect stock by variant, and review cost history. Update docs and tests.
```

**Acceptance checklist:**

- [ ] Existing one-SKU products migrate without data loss.
- [ ] Historical order lines still resolve to the right SKU.
- [ ] A parent product can contain multiple variants.
- [ ] Each variant has a unique SKU.
- [ ] Barcode is separate from SKU and duplicates are detected.
- [ ] Stock is tracked per variant and location.
- [ ] Purchase order creation/editing works.
- [ ] Partial goods receipt works.
- [ ] Received quantity updates stock exactly once.
- [ ] Supplier bill creates payable without duplicating stock.
- [ ] Freight/customs/other landed cost allocation works.
- [ ] Supplier payment changes payable balance correctly.
- [ ] Backup/restore works after migration.
- [ ] Tests cover partial receipts, over-receipt, duplicate receipt and migration rollback.

## Workstream D — POS, sales channels, orders, returns and inventory lifecycle

**Kilo prompt:**

```text
Build a connected shop sales workflow on top of the shared product variant and inventory model.

Create a fast POS screen with barcode/SKU/product search, category shortcuts, variant selection, availability, cart, quantity, discount, customer, notes, payment tender, split tender, receipt/invoice preview and cash-drawer session open/close. Support cash, card/manual terminal, bank transfer, mobile wallet, credit/unpaid and mixed tender without pretending a real payment gateway exists.

Unify POS, WhatsApp/Instagram, website/manual, marketplace, COD and wholesale orders in one order model with source channel and fulfilment status. Support pick/pack/dispatch/delivery/cancel/failure/return states.

Implement sale posting as one atomic operation: sale, lines, payment/tenders, stock movements, invoice/receipt reference and relevant customer ledger entry. Prevent duplicate posting on retry.

Build full/partial return, refund and exchange workflow tied to the original sale. Returned goods must be inspected: sellable units return to available stock; damaged units remain quarantined or are written off. Refund/payment and stock effects must not be duplicated.

Preserve existing order/invoice functionality and migrate references. Add staff/cashier attribution. Update docs and tests.
```

**Acceptance checklist:**

- [ ] POS can search products by name, SKU and barcode.
- [ ] Variant must be selected before checkout.
- [ ] Cart quantity and prices validate.
- [ ] Discounts follow configured permission/rule.
- [ ] Customer can be attached or created.
- [ ] Single and split payments record correctly.
- [ ] Cash drawer opening and closing balances calculate.
- [ ] POS sale posts sale, tender, stock and receipt exactly once.
- [ ] Online/manual/COD orders use the same shared product and order records.
- [ ] COD is not shown as cash received before bank/courier settlement.
- [ ] Partial dispatch and failed delivery can be represented.
- [ ] Return/refund links to original sale.
- [ ] Sellable return restores saleable stock only after inspection.
- [ ] Damaged return is not available stock.
- [ ] Cancelled order releases reservation correctly.
- [ ] No invoice or payment path double-reduces inventory.
- [ ] Printed receipt is readable and sums correctly.

## Workstream E — Shop analytics, customer segmentation and product segmentation

**Kilo prompt:**

```text
Add shop analytics on top of real POS, order, product variant, customer, stock and return records.

Create customer RFM segmentation (recency, frequency, monetary) with configurable period and transparent thresholds. Include Champions/VIP, Loyal, Potential Loyalists, New, At Risk, Dormant and Insufficient History. Calculate spend net of discounts/refunds and completed transactions only. Show customer balance separately from marketing segment.

Create product segmentation views: ABC by net revenue, ABC by contribution, XYZ demand stability only when enough comparable weekly history exists, fast-moving, slow-moving, high-return, low-margin, aged and stockout-risk variants. Each segment must show formula, period and drill-through.

Add analytics for new/returning customers, repeat purchase rate, AOV, sales by channel/location/staff/category/product/SKU, sell-through, days of inventory remaining, stock value, dead stock and supplier performance.

Keep report calculations in reusable domain services. Do not use AI to calculate classifications. No fake segments or arbitrary counts. Add tests for cutoffs, incomplete history, returns and filtering.
```

**Acceptance checklist:**

- [ ] RFM uses the selected period and completed sales.
- [ ] Discounts/refunds affect monetary value correctly.
- [ ] New/returning customer counts reconcile to the source set.
- [ ] Insufficient purchase history is not assigned a false segment.
- [ ] Segment labels explain their thresholds.
- [ ] ABC-by-revenue and ABC-by-contribution are separate reports.
- [ ] XYZ requires adequate comparable history.
- [ ] Fast/slow movement uses actual unit velocity.
- [ ] Sell-through formula is documented.
- [ ] Days of inventory remaining has visible data window.
- [ ] Product rankings drill into SKU-level records.
- [ ] Results update when sales/returns/stock change.

## Workstream F — Connect financial operations, Cash Flow Radar, Profitability Lab and FXTRACE to the shop

**Kilo prompt:**

```text
Integrate the existing financial modules with the new shop-first transaction model. Do not replace existing tested domain calculations without a migration and regression tests.

Cash Flow Radar must consume actual POS tenders, expected card/wallet settlement dates, courier COD payouts, customer receivables, supplier bills, purchase deposits, recurring expenses, payroll, rent, advertising, refunds, foreign customer payouts and FXTRACE-linked foreign supplier payments. Add 30/60/90-day views, cash-buffer alerts, runway, confirmed/expected/estimated distinctions and baseline-versus-scenario comparison.

Prevent duplicate events: a future expected settlement is replaced by the actual bank credit when matched; invoice and bill are not also counted as cash; purchase order, supplier bill and payment refer to one economic obligation; revenue is not treated as received cash when it is still COD/receivable.

Profitability Lab must reconcile gross sales, discounts, returns, net sales, COGS, gross profit, packaging, courier/payment fees, return handling, damaged-stock write-offs, contribution, fixed costs and operating profit. Break down by parent product, SKU, category and channel. Show actual cost coverage and estimated allocations.

FXTRACE must support incoming export receipts and outgoing foreign supplier payments. Link incoming expected/actual payout to cash flow and export invoice. Link outgoing payment, fees, conversion rate, bank debit, customs/freight and landed cost to supplier payable, purchase receipt and SKU cost history. Keep currencies separate and allow partial/pooled allocations.

Keep Karobar Score explainable and versioned. Use the extensive shop example in this specification to build integration tests. Update data dictionary, financial calculations and end-to-end flow docs.
```

**Acceptance checklist:**

- [ ] POS cash/card/wallet receipts appear in actual cash/bank records only when appropriate.
- [ ] COD customer payment and courier payout are distinct states.
- [ ] Courier expected fee is deducted once from forecast settlement.
- [ ] Customer receivable appears as future inflow once.
- [ ] Supplier bill/payable appears as future outflow once.
- [ ] Recurring bills generate once and do not duplicate.
- [ ] FX incoming expected payout appears once in forecast.
- [ ] When FX bank credit arrives, expected item is replaced by actual credit.
- [ ] FX outgoing supplier payment links to payable and forecast outflow once.
- [ ] Import freight/customs is allocated to landed cost and cash forecast.
- [ ] COGS follows the documented moving weighted-average method.
- [ ] Returns reverse sales/COGS and update stock by condition.
- [ ] Damage write-off is not hidden inside normal sales COGS.
- [ ] Gross profit, contribution and operating profit reconcile.
- [ ] All amounts retain currency and conversion source/rate.
- [ ] Cash forecast baseline and stress scenario match the example below.

## Workstream G — Improve Settlement Detective, courier analytics, receipts, Khata and exports

**Kilo prompt:**

```text
Audit the existing implemented settlement matching, courier rate cards, document verification, Khata/aging and CSV/XLSX exports. Retain tested functionality and improve only gaps found in the current source.

Make every discrepancy traceable to source records. Add filters for date, partner, location, channel, customer, supplier and status. Ensure courier rate effective dates are honored, missing rates are not zero, per-line allocations cannot be over-allocated, and manual corrections are audited.

Make receipt attachment/review usable inside purchases, expenses and payments. Preserve original files; human confirmation is mandatory for posting extracted data.

Connect customer/supplier aging and payments to the shop invoice/bill records. Maintain separate currency aging.

Improve exports for SKU variants, stock movement, sales by channel, POS shifts, customer segments, purchase orders, receipts, reconciliation, courier variance, Khata, cashflow, profitability, FXTRACE and audit records. Respect filters and protect spreadsheet formula injection.

Use the extensive example to test the PKR 200 courier variance, PKR 250 bank outstanding, PKR 450 total COD gap, supplier payable and customer aging. Report all test results.
```

**Acceptance checklist:**

- [ ] Existing matching tests still pass.
- [ ] O-102 PKR 200 extra courier deduction is flagged.
- [ ] O-104 PKR 250 bank amount remains outstanding.
- [ ] Four-order batch gap is PKR 450 without double counting.
- [ ] Customer/supplier balances match the shared invoices/bills/payments.
- [ ] Currency-specific aging is correct.
- [ ] Receipt statuses require the right validation and confirmation.
- [ ] Exports include variant SKU and source references.
- [ ] Exported numbers match on-screen filtered reports.
- [ ] CSV/XLSX files open correctly.
- [ ] Formula injection is neutralized.
- [ ] Export does not mutate source records.

## Workstream H — Global AI assistant and embedded module intelligence

**Kilo prompt:**

```text
Upgrade the existing Groq Copilot into a general conversational assistant that also understands the KAROBAR IQ workspace when the user asks business questions.

Do not limit the assistant to four preset financial topics. It must answer normal general questions about explanations, writing, planning, learning, calculations, brainstorming and conversation. It must maintain follow-up context. Do not claim live web access unless a search integration is actually built.

For business questions, use typed tools backed by existing domain functions and repositories. Implement tools for sales summaries, top products, SKU margins, stock, reorder needs, customer segments, receivables/payables, settlement issues, courier fee variance, cash forecast, receipts and FXTRACE. The app calculates amounts; Groq explains and summarizes. Return record IDs/links to support business answers.

Add contextual Ask KAROBAR entry points across Shop Overview, Products, Purchases, Inventory, POS/Sales, Customers/Segments, Settlements, Receipts, Khata, Cash Flow, Profitability, FXTRACE and Reports. Each entry point provides relevant starter questions and shares the conversation system.

Allow AI to prepare structured drafts such as product setup, purchase order, reorder list, customer reminder, cash-flow scenario and report definition. Validate drafts in the app, show a preview and require the user to approve before saving. Financial postings, stock-changing actions, refunds, settlement allocations and other consequential operations require explicit confirmation and an audit event.

The app must remain fully usable when AI is disabled or Groq fails. Hide only AI-specific controls or show a clear optional connection message. Never disable normal workflows.

Keep GROQ_API_KEY server-only and use configured GROQ_MODEL. Test general questions, workspace questions, follow-ups, missing data, tool errors, provider errors and confirmed draft actions. Do not send raw financial files or unnecessary personal data.
```

**Acceptance checklist:**

- [ ] General questions work without requiring a business workspace.
- [ ] Business questions retrieve the relevant actual workspace data.
- [ ] Follow-up questions retain conversation context.
- [ ] User can see whether business context is being used.
- [ ] Every business metric comes from application tools/domain calculations.
- [ ] Answers link to source records where appropriate.
- [ ] AI is available contextually across major modules.
- [ ] AI can prepare structured drafts.
- [ ] Drafts are validated and previewed before saving.
- [ ] Consequential actions require approval.
- [ ] AI errors do not break POS, stock, finance or reports.
- [ ] General questions are not forced into business-only answers.
- [ ] Unsupported live/current information is not falsely claimed.

## Workstream I — Full end-to-end release verification

**Kilo prompt:**

```text
Perform a complete end-to-end verification of KAROBAR IQ using the extensive connected shop example in the master specification.

Do not add broad new features during verification. Fix defects found in existing workflows, preserving the current design and shared data model.

Test this chain: create parent products and variants → receive local and foreign stock → record costs/FX payment → sell through POS and online/COD channels → issue invoice/receipt → return one item and write off damaged units → update stock/COGS/customer records → import courier and bank statements → match settlements → compare expected/actual courier fees → attach and verify source documents → review customer/supplier Khata and aging → generate cash-flow baseline and stress scenario → calculate SKU profitability and segmentation → generate Shop Overview charts and reports → ask AI questions about the exact records.

Verify all exact figures in Section 7. Add integration tests that prove one business event flows through all relevant modules exactly once.

Run lint, all tests and production build. Verify nested Vercel route refresh and the deployed Groq Copilot only if a real deployed URL and logs are available. Do not claim a deployment check you did not perform.

Return a report with passed, failed and not verified checks; list exact commands and results; list remaining defects; and tell us whether the application is a local beta, demo-ready or genuinely production-ready multi-user product.
```

**Acceptance checklist:**

- [ ] All eight variant SKUs are created and stock is tracked separately.
- [ ] Local PO receipt increases shirts/chinos once.
- [ ] Imported jacket receipt increases jackets once and links to FX/landed cost.
- [ ] POS sales post correctly.
- [ ] Online and COD orders share the same product and stock records.
- [ ] One shirt return restores stock only after inspection.
- [ ] Two damaged shirts are written off and excluded from sellable stock.
- [ ] Closing stock is shirts 83, chinos 33, jackets 57; total 173.
- [ ] Net sales are PKR 306,500.
- [ ] Gross profit is PKR 144,130 (47.0%).
- [ ] Contribution is PKR 126,700 (41.34%).
- [ ] Operating profit is PKR 24,200 (7.90%).
- [ ] COD batch expected net is PKR 24,800.
- [ ] Courier-reported net is PKR 24,600.
- [ ] Bank received is PKR 24,350.
- [ ] Courier fee variance is PKR 200.
- [ ] Bank outstanding is PKR 250.
- [ ] Total COD gap is PKR 450.
- [ ] Receivables are PKR 33,000 with Noor's PKR 8,000 in the 8–15 day overdue bucket.
- [ ] Local supplier payable is PKR 45,000 and foreign payable remains USD 500.
- [ ] Baseline cash forecast closes at PKR 432,350.
- [ ] Stress forecast closes at PKR 132,350.
- [ ] Stock valuation is PKR 344,806.
- [ ] FX incoming and outgoing payments are correctly linked and do not mix currencies.
- [ ] RFM and product segmentation can drill into supporting records.
- [ ] Dashboard chart values match reports.
- [ ] AI can answer a general question and a business-specific question correctly.
- [ ] App operations still work with AI disabled.
- [ ] Exports match the current filters and calculations.
- [ ] Lint, tests and production build results are recorded honestly.

---

# 11. Final product test matrix

Kilo must maintain a test matrix that maps each user-visible operation to a test. It is not enough to test a calculation function if the UI button does not call it correctly.

| Area | User action | Expected end-to-end result |
|---|---|---|
| Catalogue | Add a parent product with variants | Variant SKUs save; duplicate SKU is rejected; variants appear in search |
| Purchase | Receive part of a PO | Only received quantities increase on-hand; remaining PO stays open |
| Costing | Allocate freight to a receipt | Variant landed cost updates and historical cost is retained |
| POS | Complete split-tender checkout | One sale, two tender records, one stock movement per line, receipt available |
| Online order | Confirm/dispatch COD | Stock reservation and dispatch are recorded; COD remains expected from courier |
| Return | Refund one sellable item | Refund and restock are linked to original sale; net sales and COGS update |
| Damage | Write off damaged item | Stock decreases, loss is recorded, available quantity is correct |
| Segmentation | Change period or filters | RFM/ABC results update from the chosen data window |
| Settlement | Import courier and bank rows | Matching candidates and allocation balances reconcile without duplication |
| Cash Flow | Move a payout date | Daily balances and low-buffer warnings recalculate |
| Khata | Allocate partial payment | Invoice balance and aging update; payment cannot be over-allocated |
| Receipt | Upload source document | Original is preserved; extraction is reviewable; no auto-post |
| FXTRACE | Record a supplier remittance | FX fee and rate difference separate; payable and forecast update once |
| AI | Ask general question | General response works without business data |
| AI | Ask “what is my top product by contribution?” | App tool returns exact SKU/product result with source link; AI explains it |
| Export | Export filtered SKU report | File contains only matching rows and correct totals |

## 11.1 Browser-level function inventory

Kilo must inspect each visible control and label it as:
- Working and verified.
- Working but not manually verified.
- Disabled intentionally with explanation.
- Broken and requiring repair.
- Remove because it has no product purpose.

No button may remain in a visually active state if it does nothing. Search, sort, filter, pagination, date controls, tabs, modals, drawers, save/cancel, print, download, import, restore, reset, menu items and all chart drill-throughs must be included.

## 11.2 Accessibility and responsive acceptance

Use WCAG 2.2 AA as the design target where practical. At minimum verify semantic labels, keyboard operation, visible focus, text contrast, non-colour-only status indicators, appropriate input errors and sufficiently large pointer targets. Test screen-reader names for icon-only controls.

## 11.3 Release report

The final report must separate:
- Implemented and automated-tested.
- Implemented and manually-tested.
- Implemented but not tested.
- Partially implemented.
- Not implemented.
- Blocked by external configuration.

Do not call the product production-ready because the homepage looks polished or `npm run build` passes.

---

# 12. Realistic delivery order for a two-person team

You also need time to build LOG KYA KAHENGE? Avoid allowing the scope to expand endlessly. Build the connected shop experience first and keep advanced automation focused.

Recommended order:

1. Audit the current source and preserve what already works.
2. Redesign the global UX and build the real Shop Overview.
3. Add parent products, variants, SKU/location stock and purchase receiving.
4. Add POS, sales channels, returns, payments and cash drawer.
5. Add sales analytics and customer/product segmentation.
6. Connect shop sales/purchases to existing reconciliation, Khata, cashflow, profitability and FXTRACE.
7. Expand general + business-aware Copilot across modules.
8. Full integration, export, test and deploy.

If time becomes tight, do not build every secondary AI suggestion. Ensure the complete manual shop workflow works first: catalogue → purchase → receipt → stock → sale → payment → return → profit → cashflow. Then add settlement and FX connections. AI should improve the experience but must not delay core transaction reliability.

## Simple two-person workflow

- One person is the Driver: controls the repository, sends Kilo prompts, approves plans and pushes accepted changes.
- The other is the Reviewer: checks the plan, tests the browser, checks figures and reports bugs.
- Only one person edits the shared repository at a time.
- Both review the same example business and acceptance figures.
- Switch roles periodically so both can operate Kilo and review results.
- Keep the browser preview open while working; use the live page after each meaningful change.

---

# 13. Documentation Kilo must keep synchronized

Create or update these files based on the actual implementation:

- `README.md` — what the product does, setup, commands, environment variables and deployment.
- `docs/RETAIL_PRODUCT_SPEC.md` — shop and finance product behavior.
- `docs/SHOP_DATA_MODEL.md` — products, variants, purchases, sales, inventory and relationships.
- `docs/END_TO_END_FLOWS.md` — source-to-report workflows and event links.
- `docs/AI_PRODUCT_SPEC.md` — general AI, business Q&A, contextual actions and optionality.
- `docs/UX_REDESIGN_SPEC.md` — design tokens, navigation, typography, tables, forms, mobile and chart behavior.
- `docs/FINANCIAL_CALCULATIONS.md` — formulas for sales, margins, contribution, cashflow, FX and stock valuation.
- `docs/IMPORT_FORMATS.md` — actual import and export schemas.
- `docs/RECONCILIATION_RULES.md` — exact matching and allocation rules.
- `docs/TEST_PLAN.md` — real automated and manual tests.
- `docs/PRODUCTION_READINESS.md` — accurate release limitations and verified results.
- `docs/ROADMAP.md` — priority-based work only; no old numbered phase language.
- `docs/CHANGELOG.md` — actual changes.

Do not create multiple conflicting documents with duplicate descriptions. Update existing files where they already serve the same purpose, or add a short cross-reference.

---

# 14. Research references and design rationale

These sources were reviewed to inform the shop workflow and interface specification. Use them as references, not as a request to copy their branding or product screens.

1. Shopify POS features — product variants, inventory states, barcode labels, purchase orders, stock receiving, multi-location inventory, sales/customer/finance reporting: https://www.shopify.com/pos/features
2. Shopify Help — SKUs as internal inventory identifiers and distinct from barcodes: https://help.shopify.com/en/manual/products/details/sku
3. Shopify inventory analytics — sell-through, days of inventory remaining and ABC product analysis: https://help.shopify.com/en/manual/products/analytics
4. Shopify ABC inventory analysis — configurable interpretation of A/B/C product contribution and practical inventory prioritization: https://help.shopify.com/en/manual/inventory-and-locations/fundamentals/abc-analysis
5. Shopify inventory reporting — variant-level ABC, sell-through and inventory remaining measures: https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/default-reports/inventory-reports
6. Square Retail — retail POS, purchase orders, receiving, returns, COGS, inventory, sales reports and customer data: https://squareup.com/us/en/point-of-sale/retail
7. Square Retail capabilities — barcode/quick count, stock alerts, supplier purchase orders, receiving and multi-location stock: https://squareup.com/us/en/retail/capabilities
8. W3C Web Content Accessibility Guidelines 2.2 — focus, pointer target size, input and interaction accessibility: https://www.w3.org/TR/WCAG22/
9. Groq OpenAI compatibility — base URL and compatible client configuration: https://console.groq.com/docs/openai
10. Groq chat completions API — model is an explicit request parameter: https://console.groq.com/docs/api-reference
11. Vercel Functions — server-side functions for API/provider calls: https://vercel.com/docs/functions
12. Vercel Environment Variables — values apply to new deployments after changes: https://vercel.com/docs/environment-variables

## What the research means for KAROBAR IQ

- Track stock at the variant level, not only the parent product.
- Keep SKUs distinct from barcodes.
- Make inventory states visible (available, committed/reserved, incoming, on-hand and damaged).
- Connect purchase orders, receipts, transfers, POS and online sales to a shared inventory ledger.
- Give shop owners sales by item/category/channel, inventory sell-through, stock cover and ABC insights.
- Show customer order history, repeat buying and useful customer segments.
- Use clear, accessible data tables and interactive controls instead of tiny decorative cards.
- Keep AI provider calls server-side; configure the model explicitly.

---

# 15. The first instruction to Kilo

Start with Workstream A only. The latest repository already has significant working financial features. The first job is to compare the actual code with this new shop-first specification and report what needs to be extended. Do not tell Kilo to regenerate the application, do not paste every workstream at once, and do not approve a rewrite before it has explained how current data and working functionality will be preserved.

**Definition of success:** A shop owner can manage products and exact SKUs, purchase and receive stock, sell through POS or online channels, process returns, reconcile courier and bank settlements, understand customer/supplier balances, see actual and forecast cash, calculate product-level profit, track foreign payments, segment customers/products, and use AI assistance throughout—while the underlying business operations still work normally when AI is disabled.
