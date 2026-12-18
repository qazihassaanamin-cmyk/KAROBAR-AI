# KAROBAR IQ — Product Specification

**Product:** KAROBAR IQ — business finance and operations management.  
**Optional sample workspace:** Ahsan Clothing Store, a fictional Pakistani online COD clothing seller, used only as clearly labelled sample data. A new customer workspace starts empty.  
**Release status:** local, browser-based workspace (no user accounts, cloud sync or bank/courier connections).  
**Sample snapshot date (for the sample cash-flow workspace):** 17 December 2026.

## Product purpose

KAROBAR IQ connects a small business's sales, stock, courier settlements, bank credits, expenses, receivables, foreign invoices, and product economics into one shared business record. It should explain what money means and what the owner may need to investigate, rather than present disconnected decorative dashboards.

## Users and first use case

Primary users are Pakistani online sellers, small business owners, freelancers/exporters, and growing businesses using spreadsheets. The first demonstration prioritizes the COD clothing seller. One fictional business and one consistent dataset are used across modules.

## Product boundaries

KAROBAR IQ is not a bank, payment gateway, courier integration, lending/loan-approval platform, official credit-rating agency, tax-filing system, ePRC issuer, or replacement for an accountant. It does not automatically access bank accounts. Any sample records are fictional and clearly marked as sample data. Screens must distinguish recorded/imported data, estimates, projections, and sample records. No cloud synchronization is implied by local browser storage.

## Modules and requirements

### Settlement Detective
Reconcile three stages: order expected net settlement, courier-reported amount, and actual bank credits. Identify matched/unmatched records, duplicates, partial settlements, unexplained deductions, outstanding bank credits, and allocation issues. A bank transaction may cover multiple orders and an order may be paid partially. Support manual allocations and show separate discrepancy stages to avoid double counting. Demo totals: expected PKR 14,750; courier-reported PKR 14,250; bank received PKR 14,000; unexpected courier deduction PKR 500; bank settlement outstanding PKR 250; total gap PKR 750. The PKR 500 and PKR 250 describe different stages.

### Cash Flow Radar
Show a daily estimated cash position over 30 days: opening cash, dated expected inflows and planned expenses, and closing balance. Clearly separate actual cash from expected cash. Allow scenarios such as delayed receipts and unexpected expenses, and show daily movement. Demo opening cash PKR 100,000; expected closing cash PKR 80,250. Stress case delays PKR 250 from 20 Dec 2026 to 3 Jan 2027 and adds PKR 12,000 on 22 Dec; within the 30-day horizon the closing balance is PKR 68,250.

### Karobar Score
Explainable Business Readiness Index, not an official credit score and never an eligibility/approval prediction. Components: settlement reconciliation 25%, cash reserve strength 25%, profitability 20%, receivables health 15%, record completeness 15%. Each available component is 0–100 using documented rules. Require at least three valid components; renormalize weights across available components and explicitly show unavailable components and reasons. Explain positive and negative drivers and practical record improvements.

Scoring method: settlement score is allocated PKR bank-credit value divided by positive expected settlement value for dispatched orders, capped at 100; it requires positive expectations, courier-reported value and bank credits. Cash reserve score scales recorded actual opening cash divided by monthly fixed expenses to a three-month reference; both records are required. Profitability score uses the average contribution margin of valid active PKR products, scaled from 0 at break-even to 100 at a 50% average margin; valid positive-price and non-negative variable-cost records are required. Receivables score is the share of outstanding recorded PKR invoice and scheduled-receivable value that is not overdue; only positive outstanding balances with due-date evidence are counted, paid/received entries are excluded, and linked invoice/obligation values must not be double-counted. Completeness score is the proportion of six present record groups: products with prices/costs, orders/items, courier reports, PKR bank credits, monthly fixed expenses, and invoices/scheduled receivables; a business profile is required. Each method, its evidence, improvement guidance and unavailable reason must be visible. Missing data is unavailable, not zero; valid measured zeroes remain valid. With fewer than three valid categories, show no overall score. This is KAROBAR IQ's fictional record-based indicator only; it is not an official credit score, bank rating, lending approval or claim that a business qualifies for a loan.

### FXTRACE
FXTRACE is a manual foreign-payment tracker built on the shared local business records. Users can create, review, edit and remove records for USD, EUR, GBP and AED invoices, client, provider and same-currency fee, payout, Pakistani bank credit, user-provided benchmark, references, notes and supporting-document references. The page shows each payment stage and leaves calculations unavailable when required evidence is missing. It does not import provider/bank records or connect to a financial institution or regulator.

Net payout = gross invoice amount − provider fee, both in the invoice currency. Realized rate = actual PKR bank credit ÷ net foreign payout. Benchmark value = net foreign payout × the user-entered PKR-per-foreign-unit benchmark. Difference = benchmark value − actual PKR bank credit. Money is stored in integer cents/paisa and calculated to the nearest minor unit; displayed rates are rounded to two decimal places. A missing bank credit leaves the realized rate and benchmark difference unavailable, not zero. A zero rate or non-positive net payout is invalid. The difference is only a comparison to the entered benchmark, not a guaranteed loss/gain or an official rate.

ePRC details are a manually maintained reference and status register only. KAROBAR IQ never generates or issues an official ePRC. All sample FX values and documentation references are fictional; the sample ePRC is explicitly a placeholder. Demo: invoice USD 1,000; fee USD 25; payout USD 975; bank credit PKR 270,000; benchmark PKR 280/USD; realized rate about PKR 276.92/USD; benchmark value PKR 273,000; illustrative difference PKR 3,000.

### Profitability Lab
For each product calculate contribution = selling price − variable costs and contribution margin. Include packaging, delivery, COD/payment fees, discounts, returns/other variable costs. Include monthly fixed expenses, sales mix and what-if inputs. Calculate weighted selling price, weighted variable cost and contribution, break-even equivalent units/revenue, target-profit quantity, and margin of safety. Label equivalent units theoretical and distinguish rounded whole-product mix outcomes. Demo monthly fixed expenses: rent 40,000; salaries 60,000; utilities 15,000; other 15,000; total PKR 130,000. Product and sales-mix figures are in DATA_DICTIONARY.md.

### Receipt & Source-Document Verification (Document Verification)
Attach receipts, supplier bills, purchase invoices and payment confirmations to business records. Accepted file types: JPG, JPEG, PNG, WebP and PDF (checked by extension and content magic bytes), maximum 10 MB. The original file is stored unchanged as a binary blob in IndexedDB and is never overwritten. A document may be linked to an existing expense (no duplicate expense record); a new ledger expense is posted only from a document that is already `verified`. Statuses are exactly `verified`, `needs_review` and `flagged`. Extraction (vendor, date, reference, currency, subtotal, tax, fee, total, line items) is suggestive only and must be reviewed and confirmed by a user; a document is never marked verified automatically. Validation checks missing required fields, subtotal/tax/fee vs total, line-item mismatch, negative values, duplicate reference, duplicate file (hash) and currency inconsistency. Every upload, edit, status change, confirmation and link is recorded in an audit trail. Verification means the information was checked and confirmed — it does not guarantee document authenticity. OCR is not bundled; a lightweight filename suggestion helper is provided as non-authoritative assistance.

### Sales & Inventory Manager
Manage products/SKUs, purchase costs/prices, stock, customers, multi-item orders, discounts, shipping, order/payment status, invoices, returns and damaged goods. Invoice output supports printing/PDF through browser facilities and manually entered tax where applicable; do not claim comprehensive Pakistan legal/tax compliance. Invoice is not proof of payment. Stock lifecycle: confirmed order reserves stock; dispatch reduces physical stock; pre-dispatch cancellation releases reservation; only received and confirmed sellable returns restore saleable stock. Damaged goods remain unavailable. A linked invoice must never cause a second stock deduction.

### Business Copilot
Read-only workspace assistant running on Groq. It explains verified app calculations in plain language. It is not the financial source of truth. Users explicitly request each answer; the app calculates figures and sends only allowlisted computed facts (and the question) to the configured model provider. Do not send customer contact fields, business notes, raw statements, uploaded files or credentials. The model cannot create or change records and must not recalculate amounts, invent facts, make lending claims or present Karobar Score as a credit rating. AI-generated text is clearly labelled and the core product remains usable when the server or provider is unavailable.

### Command Centre
Upgrade the home Dashboard into a connected overview using the existing shared IndexedDB snapshot. Show recorded dispatched order value, settlement reconciliation, cash forecast and upcoming events, stock at/below its existing reorder threshold, shared profitability calculations, Karobar Score and FXTRACE record counts. Clearly distinguish recorded amounts from forecasts and planning figures. Every summary links to its source module; unavailable source records use explicit empty/unavailable states. Reuse the domain functions and do not duplicate financial formulas, create dashboard-only records or add decorative/fabricated charts. Refresh when shared records change and when returning to the tab.

## Optional sample business

The sample workspace (Ahsan Clothing Store; Pakistan; PKR; online COD clothing; all sample records fictional) is opt-in only. A new customer workspace starts empty and is created from the Dashboard onboarding form. Product catalogue: Black Shirt (SH-BLK), price 2,500, purchase 1,200, packaging 100, delivery 150, other variable 50, total variable 1,500, opening stock 100; Blue Trousers (TR-BLU), price 3,500, purchase 1,600, packaging 100, delivery 200, other 100, total 2,000, opening stock 60; Black Jacket (JK-BLK), price 6,000, purchase 3,000, packaging 150, delivery 250, other 100, total 3,500, opening stock 20. Currency is PKR throughout unless specified.

Orders: O-101 two Black Shirts, gross 5,000, courier fee 250, expected net 4,750; O-102 two Blue Trousers, gross 7,000, fee 250, expected net 6,750; O-103 one Blue Trousers, gross 3,500, fee 250, expected net 3,250. All dispatched. Stock after dispatch: shirts 98, trousers 57, jackets 20. Courier reports O-101 4,750, O-102 6,250 (unexplained additional deduction 500), O-103 3,250. Bank B-01 PKR 11,000 covers O-101 and reported O-102; B-02 PKR 3,000 covers PKR 3,000 of O-103's reported PKR 3,250.

Cash forecast items: opening PKR 100,000 on 17 Dec 2026; inflows PKR 250 on 20 Dec (remaining O-103 settlement) and PKR 30,000 on 22 Dec (other receivable); outflows PKR 20,000 on 19 Dec (supplier), PKR 15,000 on 25 Dec (salaries), PKR 5,000 on 28 Dec (utilities), PKR 10,000 on 1 Jan 2027 (rent). Historical B-01/B-02 credits are already in opening cash; disputed PKR 500 is not a guaranteed inflow.

Profitability sales mix: shirts contribution 1,000 at 50%; trousers 1,500 at 30%; jackets 2,500 at 20%. Weighted price PKR 3,500; variable cost PKR 2,050; contribution PKR 1,450; margin about 41.43%. Break-even is about 89.66 equivalent units, rounded up to 90; exact mix for 90 is 45 shirts/27 trousers/18 jackets, revenue 315,000, contribution 130,500, operating profit 500. Target profit PKR 100,000 requires about 158.62 equivalent units (159 theoretical); preserving exact whole-number 50/30/20 mix requires 160 units (80/48/32), revenue 560,000, contribution 232,000, operating profit 102,000.

## Currency and money

Every amount has a currency. Prefer integer minor units internally (PKR paisa, USD cents) and explicit conversion rates for cross-currency calculations. Never add amounts in different currencies without explicit conversion. Format PKR consistently and show currency.

## Acceptance principles

A feature is accepted only after it is tested against documented examples, the browser preview is inspected at required widths, and build/lint/tests are run where available.
