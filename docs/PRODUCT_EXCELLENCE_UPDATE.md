# Product excellence update

Baseline: main commit `667565e9ef295b11a6dec97ee72ff2bfeed4791f`, which includes the earlier UI redesign. Existing React/TypeScript/Vite/IndexedDB architecture and schema version 11 are retained. No migration, API credential, or customer-record rewrite is introduced.

## Verified defects and repairs
- POS search omitted the variant SKU and could display old asynchronous search results. Search now includes exact SKU/barcode, name, variant attributes, category and tags; exact matches rank first; inactive products/variants are excluded and results do not mutate stock.
- Quick-add for multi-variant families now opens variant search instead of posting an ambiguous product. Parent stock totals include all sibling SKU balances.
- Analytics lacked a SKU selector and Today/Yesterday choices. These are now available, with reset, no-results recovery, searchable customer/product tables and sales breakdown source records. Calculation failures show a recoverable error instead of taking down the route.
- Analytics and Shop Overview now use the same historical date-based purchase-cost lookup for sales. Future-only or conflicting same-day history is missing evidence; catalogue fallback remains an estimate when no history exists. Historical records have date-only precision, so intraday cost changes cannot be reconstructed reliably.
- Actual SaleReturn refunds take precedence over linked return stock movements on Shop Overview; sellable items reverse purchase cost; damaged items retain cost. Return-only periods can show negative net sales rather than misleading zero. Legacy unlinked stock-return estimates retain their existing limitations.
- Analytics contribution is unavailable if sale cost evidence is incomplete. Breakdown rows include source IDs. The Copilot sales summary will not state gross profit as fact when cost coverage is incomplete.
- General chat is available explicitly in Ask KAROBAR, with no workspace facts supplied; long previous assistant replies are bounded to the existing server message limit.
- J. reference workspace uses a single shared example dataset with retail assortment, locations, transactions and existing finance records. It is opt-in, not a claim about J.'s internal business. Loading it into an existing workspace requires explicit replacement confirmation. Normal business creation remains empty.
- Shorter page copy, smaller provenance notices, reduced repeated labels, and module search. Existing workflow navigation remains functional.

## Financial definitions and boundaries
Merchandise net sales = gross item revenue - applicable discounts - recorded refunds. Sales are not cash received. Receipt of goods is not payment. Contribution = net sales - purchase COGS - recorded/estimated variable fulfilment costs; it is not operating profit. The legacy overview's expense treatment, analytics RFM order-cohort treatment, current-vs-historical stock snapshots and legacy unlinked return approximation still require broader reconciliation across exports, profitability, cash flow and Copilot tools. Analytics/Overview date anchors retain their documented existing distinction (live today vs workspace snapshot). PKR sales only; foreign invoices/payouts must remain separately currency tagged.

## Acceptance and limitations
The new tests exercise a single J. reference dataset and independently computed sales/cost/refund values, date presets, exact variant selection, missing historical cost, persisted SKU search, purchase order/receipt, POS tender/invoice, idempotent sale and return, parent stock aggregation, analytics and a validated backup round-trip. They complement the existing repository tests, rather than replace them.

This update is a focused improvement increment, not a full production-readiness certification. The complete application still requires all-control browser acceptance, actual print/output checks, FXTRACE/settlement/Khata/payment allocations and external service live checks, large data performance, accessibility and a complete independent finance reconciliation. No claim of actual J. transactions, live Groq verification, or all-module end-to-end acceptance is made. The repository remains local-first; no authentication or cloud synchronisation is introduced.
