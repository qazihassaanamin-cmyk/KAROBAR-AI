# Data Dictionary

Amounts are integer minor units internally where practical and always have a currency. A new customer workspace starts empty; the optional sample workspace (Ahsan Clothing Store) contains fictional sample records only and is marked with `provenance: "demo"`.

## Shared entities

- **Business**: `id`, `name`, `countryCode`, `baseCurrency`, `businessType`, `snapshotDate`, `provenance` (`demo` | `manual`), `createdAt`, `updatedAt`. A customer-created business has `provenance: "manual"`; the sample business has `provenance: "demo"`.
- **Product (parent / legacy summary)**: `id`, `name`, parent-level catalogue metadata (`description`, `category`, `brand`, `defaultSupplierId`, `season`, `tags`, `imageUrls`), and legacy-compatible summary SKU, prices, costs and stock totals. After migration, sellable prices, costs, SKU and location inventory are authoritative on `ProductVariant` and `StockBalance`; parent totals are synchronized summaries.
- **ProductVariant**: one sellable SKU within a parent product; `productId`, `displayName`, variant `attributes` (`size`, `color`, `style`, `pack`, `material`), unique normalized `sku`, separate optional `barcode`, selling price, purchase/variable costs, optional landed-cost breakdown, cost method, optional weight, reorder point, preferred supplier, stock summary, active state and provenance. SKU uniqueness is enforced within the business. Duplicate barcode values are surfaced for review, not treated as unique SKUs.
- **Location**: `id`, `name`, `kind` (`shop`/`warehouse`/`stockroom`), default and active flags, timestamps.
- **StockBalance**: `variantId`, `productId`, `locationId`, `onHand`, `reserved`, `incoming`, `inTransit`, `damagedQuarantined`, `returnedAwaitingInspection`, `updatedAt`. Inventory is tracked per sellable variant and location; available sellable stock is on-hand less reserved.
- **Customer**: `id`, `displayName`, optional contact fields, `createdAt`; protect private contact data and never send it to AI.
- **Order**: `id`, `customerId?`, `orderDate`, `status`, `paymentMethod`, `currency`, `items[]`, `discount`, `shipping`, `grossTotal`, `expectedCourierFee`, `expectedNetSettlement`, `provenance`. Items include `productId`, `quantity`, `unitPrice`, `discount`.
- **OrderTender**: `id`, `orderId`, `method`, `amountMinor`, `reference?`, `expectedSettlementDate?`, `cashDrawerSessionId?`, `createdAt`. A dated non-cash tender can create an expected POS receipt in Cash Flow Radar; a matching PKR bank credit/allocation replaces the expected amount.
- **Invoice**: `id`, `orderId?`, `invoiceNumber`, `issueDate`, `dueDate?`, `status`, `currency`, `lines[]`, `discount`, `shipping`, `manualTax?`, `total`, `paidAmount`. An invoice does not establish payment or independently change stock.
- **StockMovement**: `id`, `productId`, optional `variantId`/`locationId`, `quantity`, optional `unitCostMinor`, `kind` (reservation, dispatch, release, sellable/damaged return, adjustment, purchase receipt, damaged purchase receipt, purchase return), `sourceKey`, `occurredAt`, `note`, provenance. Source keys prevent repeat posting of the same stock event.
- **ProductCostHistory**: dated cost snapshot by `productId` and optional `variantId`/`goodsReceiptId`, with purchase and variable costs, optional landed unit cost and breakdown, currency, source and note.
- **CourierSettlementLine**: `id`, `courierName`, `orderId?`, `batchReference?`, `reportedNet`, `currency`, `settlementDate?`, `status`, `sourceImportId?`.
- **BankTransaction**: `id`, `bankReference`, `postedAt`, `amount`, `currency`, `direction`, `sourceImportId?`.
- **SettlementAllocation**: `id`, `bankTransactionId`, `settlementLineId?`, `orderId?`, `allocatedAmount`, `currency`, `createdAt`; allocations can be many-to-many, must not exceed source amounts without explicit exception handling.
- **CashFlowItem**: `id`, `date`, `description`, `amount`, `currency`, `direction`, `certainty` (actual, expected, planned, scenario), `sourceId?`, `scenarioId?`.
- **Expense**: `id`, `date`, `category`, `amount`, `currency`, `recurrence?`, `status`, `provenance`.
- **ExportInvoice**: foreign invoice number (`reference`), optional client, invoice currency and amount, provider, same-currency provider fee, calculated net payout, invoice/payout dates, provider reference, notes, supporting-document references and provenance.
- **FXPayout**: optional actual PKR bank credit/date and bank reference, optional user-provided benchmark rate/date/source, calculated realized rate and benchmark comparison, provider reference and provenance. Missing bank credit is absent, not a zero amount.
- **ImportFxPayment**: outgoing supplier remittance with foreign-currency principal and fees kept separate; optional principal/fee conversion rates, PKR bank debit/reference/date, customs/freight dates and amounts, supplier bill/PO/goods-receipt links, and PKR landed-cost allocations by SKU. A planned record forecasts a debit; a paid record is not projected again. Currency balances remain separate.
- **PRCRecord / EvidenceDocument**: manually maintained ePRC reference/status and optional linked document evidence. A placeholder is fictional; these records do not issue or verify an official ePRC.
- **Provenance**: `demo`, `manual`, `imported`, `calculated`, `estimated`, `projected`; retain source and timestamps where applicable.
- **CourierPartner**: `id`, `name`, `currency`, `active`, `createdAt`, `updatedAt`.
- **CourierRateCard**: `id`, `courierPartnerId?`, `courierName`, `effectiveDate`, `currency`, `flatShippingMinor`, `weightBaseKg?`, `weightChargePerKgMinor?`, `zoneRatesMinor?`, `codFlatFeeMinor?`, `codPercentBasisPoints?`, `returnFlatFeeMinor?`, `fuelSurchargeMinor?`, `remoteAreaSurchargeMinor?`, `additionalServiceFeeMinor?`, `taxPercentBasisPoints?`, `notes?`. Rate cards are effective-dated, so changing a card never rewrites earlier orders.
- **MatchAuditEntry**: `id`, `createdAt`, `actor` (`system` | `user`), `action` (`auto_match`/`manual_match`/`correct`/`remove`/`review_flag`), allocation/bank/courier/order references, `rule?`, `previousValue?`, `newValue?`, `reason?`.
- **Matching identifiers**: Orders support optional `trackingNumber`, `consignmentNumber`, `courierPartner`, `dispatchDate`, `deliveryDate`, `returnStatus`; courier lines support `trackingNumber`, `consignmentNumber`, `settlementReference`, `actualCourierFeeMinor`, `actualReturnFeeMinor`; bank transactions support optional `settlementReference`. `BankAllocation` adds optional `matchRule`, `matchStatus`, `explanation`, `correctedFrom`, `correctionReason`, `correctedAt`.
- **SourceDocument**: `id`, `name`, `kind` (`expense`/`supplier_bill`/`purchase`/`payment`), optional `linkedExpenseId`/`linkedPaymentRecordId`/`linkedOrderId`/`linkedInvoiceId`, `fileName`, `mimeType`, `fileSizeBytes`, `fileHash` (SHA-256), `blobId`, `status` (`verified` | `needs_review` | `flagged`), `extractedFields?`, `confirmedFields?`, `validationIssues[]`, `confirmedByUser`, `createdAt`, `updatedAt`, `provenance`, `audit[]`. `ExtractedDocumentFields` = vendor, documentReference, date, currency, subtotal, tax, fee, total, lineItems (description/quantity/unitPrice/lineTotal). `DocumentAuditEntry` = action (uploaded/fields_extracted/fields_edited/status_changed/confirmed/linked/unlinked), actor, at, note, changes, previousStatus/newStatus. `Expense` adds optional `documentId` and `documentKind` to link a document to an existing expense without duplicating it.
- **DocumentBlob**: `id`, `documentId`, `mimeType`, `fileName`, `data` (original ArrayBuffer, never overwritten), `createdAt` — stored in the `documentBlobs` IndexedDB store.
- **Customer extras**: optional `openingBalanceMinor` and `openingDueDate` (opening amount the customer owes). **Invoice** adds optional `customerId`.
- **Supplier**: `id`, `name`, `phone?`, `email?`, `openingBalanceMinor`, `openingDueDate?`, provenance, timestamps.
- **SupplierBill**: `id`, `supplierId`, `billNumber`, `issueDate`, `dueDate?`, `amountMinor`, `currency`, `status` (`unpaid`/`partly_paid`/`paid`/`cancelled`), optional `purchaseOrderId`/`goodsReceiptId`, `note?`. A receipt can have at most one linked supplier bill; recording a bill changes payables, never on-hand stock.
- **PaymentAllocation**: `id`, `paymentRecordId`, `targetType` (`invoice`/`supplier_bill`), `targetId`, `allocatedMinor`, `currency`, `createdAt`. One payment may cover several targets; a target may be covered by several payments; allocations never exceed payment or target outstanding.
- **LedgerAdjustment**: `id`, `partyType` (`customer`/`supplier`), `partyId`, `kind` (`credit_note`/`debit_note`), `amountMinor`, `currency`, `date`, `reason`, `targetInvoiceId?`, `targetBillId?`, `reversalOf?`. Reversals add an opposite row rather than deleting.
- **RecurringObligation**: `id`, `name`, `category` (`rent`/`salaries`/`utilities`/`advertising`/`subscription`/`restocking`/`other`), `payee?`, `amountMinor`, `currency`, `frequency` (`weekly`/`monthly`/`quarterly`/`yearly`/`custom`), `customIntervalDays?`, `startDate`, `endDate?`, `nextDueDate`, `status` (`active`/`paused`/`cancelled`), `notes?`.
- **PurchaseOrder**: supplier and destination location, unique `poNumber`, order/expected dates, status (`draft`/`ordered`/`partially_received`/`received`/`cancelled`), currency, expected shipping/other costs, notes and provenance. Creating or editing a PO changes incoming quantity, not on-hand stock.
- **PurchaseOrderLine**: PO, parent and variant references, ordered/received quantities, unit cost and discount. Receipts cannot exceed the remaining ordered quantity.
- **GoodsReceipt**: unique GRN/source key, supplier, optional PO, location, receipt date, confirmed status and note. Posting is idempotent by source key.
- **GoodsReceiptLine**: received and damaged quantities, variant/PO-line references, unit cost, allocated landed cost and landed unit cost; discrepancy notes remain reviewable. Damaged goods increase quarantine rather than sellable on-hand.
- **LandedCostAllocation**: receipt/source references, optional supplier bill, description, category (`freight`/`customs`/`insurance`/`handling`/`other`), PKR amount, allocation method (`by_value`/`by_quantity`/`by_weight`/`manual`) and timestamp. Integer minor-unit shares must sum exactly to the entered amount.
- **PurchaseReturn**: supplier, optional receipt/PO, variant and location, quantity, returned unit cost, total supplier credit, reason and date. The linked stock movement and optional supplier credit-note adjustment do not delete the original receipt or bill.
- **FinancialObligation extras**: `recurringSourceId?`, `occurrenceKey?` (unique per generated occurrence), `category?`, `payee?`, `notes?`, plus `skipped` status.
- **PaymentRecord extras**: `customerId?`, `supplierId?`, `note?`, `reversalOf?`, and `supplier` payer type. **BusinessProfile** adds optional `minCashBufferMinor` (low-balance warning threshold).
- **Product extras (SKU economics)**: optional `landedCost` (`ProductLandedCost`: importCostMinor, inboundTransportMinor, storageCostMinor, outboundShippingMinor, codFeeMinor, paymentProcessingFeeMinor, promotionCostMinor, damagedStockLossMinor, otherLandedCostMinor — per unit, PKR minor), `costMethod` (`moving_weighted_average`/`fifo_estimate`/`manual_standard`), `estimatedReturnRatePercent`, `returnCostMinor`, `damagedStockLossMinor`, `deliveryIncludesCourier` (prevents double-counting courier fees).
- **ExportInvoice extras**: optional `platformFeeMinor`, `transferFeeMinor`, `conversionFeeMinor`, `otherFeeMinor` (same foreign currency, kept separate from FX effects), `appliedExchangeRateMinorPerUnit` (PKR minor per 1 foreign unit, provider-applied; recorded by user). `netPayoutMinor` = gross − total foreign fees.
- **FXPayout extras**: `payoutAmountMinor?` (foreign amount covered — enables multiple partial payouts per invoice; absent = full invoice net payout), `isPooledPayout?` (one bank credit covering several invoices). Realised rate, benchmark value and benchmark difference remain optional (unavailable when bank credit/benchmark missing).
- **FXPayout expected proceeds**: optional `expectedBankCreditMinor` is the user-entered provider-advised PKR amount, distinct from `bankCreditMinor` (actual receipt). A matched actual replaces, rather than adds to, that expected event.
- **ExportInvoice** adds optional `exportOrderId` to trace an incoming foreign payout to the originating shop order.
- **Outgoing import FX**: `ImportFxPayment` records link remittance/payment fees and bank debit to supplier bill, PO, receipt and SKU allocation. Product cost history rows use stable `import-fx-cost:<payment-id>:<variant-id>` IDs so edits replace the linked cost snapshot rather than duplicate it.

## Workstream F shared-data integration

- Cash flow keeps `financialObligations` authoritative when a source key already links an invoice, bill, courier item, recurring occurrence or FX payment. A linked future actual PKR bank receipt or paid remittance suppresses its still-open scheduled obligation. Otherwise it derives dated expected customer invoices, outstanding courier settlements, supplier bills, recurring templates and export payouts; future matched PKR bank credits are marked Actual and reduce the expected courier remainder. Historical bank credits remain in opening cash.
- FX-to-PKR forecasts require either a user-recorded expected PKR payout or provider-applied conversion rate. USD/EUR/GBP/AED values are not summed as PKR. Planned supplier remittance and customs/freight are separate PKR outflows; a bill linked to the remittance is not added a second time.
- The actual-profit bridge reads orders/order items, returns, dispatch-cost evidence, dated product cost history, categorized expenses and actual courier-fee fields. Missing payment processing and return-handling evidence remains unestimated; cost coverage is shown separately.
- The Nisa acceptance dataset is test-only in `src/tests/workstreamF.integration.test.ts`; it is never seeded into a user workspace.
- **FxPayoutAllocation**: `id`, `payoutId`, `exportInvoiceId`, `foreignAmountMinor`, `bankCreditMinor`, `currency` (invoice currency), `createdAt` — splits a pooled payout across invoices proportionally to foreign amounts. Stored in the `fxPayoutAllocations` store.

## Ahsan Clothing Store seed values

Business: Pakistan, PKR, online COD clothing; fictional demonstration data. Fixed expenses monthly: rent 40,000; salaries 60,000; utilities 15,000; other 15,000; total 130,000 PKR.

| Product | SKU | Price | Purchase | Packaging | Delivery | Other | Total variable | Opening stock |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Black Shirt | SH-BLK | 2,500 | 1,200 | 100 | 150 | 50 | 1,500 | 100 |
| Blue Trousers | TR-BLU | 3,500 | 1,600 | 100 | 200 | 100 | 2,000 | 60 |
| Black Jacket | JK-BLK | 6,000 | 3,000 | 150 | 250 | 100 | 3,500 | 20 |

All values in this seed table are PKR. Dispatched orders: O-101 two shirts, gross 5,000, fee 250, expected net 4,750; O-102 two trousers, gross 7,000, fee 250, expected net 6,750; O-103 one trouser, gross 3,500, fee 250, expected net 3,250. Total quantity 5, gross 15,500, fees 750, expected net 14,750. Post-dispatch physical stock is 98 shirts, 57 trousers, 20 jackets.

Courier reported net: O-101 4,750; O-102 6,250 (unexplained additional deduction 500; flag as an issue); O-103 3,250; total 14,250. Bank credits: B-01 11,000 allocates O-101 and O-102 reported net; B-02 3,000 allocates 3,000 of O-103 reported net. Bank total 14,000. Difference stages: expected minus courier-reported = 500; courier-reported minus bank received = 250; expected minus bank = 750. Never add the same outstanding amount twice.

## Cash flow seed (snapshot 17 Dec 2026)

Opening cash PKR 100,000. Inflows: 20 Dec, remaining O-103 settlement, 250; 22 Dec, other receivable, 30,000. Outflows: 19 Dec supplier payment 20,000; 25 Dec salaries 15,000; 28 Dec utilities 5,000; 1 Jan 2027 rent 10,000. Base closing cash PKR 80,250. Historical bank credits are already included in opening cash and must not recur as inflows. Do not project disputed courier deduction as guaranteed income. Stress scenario delays the 250 inflow to 3 Jan 2027 and adds a 12,000 expense on 22 Dec; 30-day closing is PKR 68,250.

## Phase 5 Cash Flow Radar semantics

- The forecast starts on the business snapshot date (17 Dec 2026) and has 30 daily closing-balance points, through 15 Jan 2027 inclusive.
- Opening cash is the received `opening-cash` financial obligation and is labelled **Actual**. It is the starting balance, not a future inflow.
- Future, unpaid `FinancialObligation` records are scheduled cash movements: `estimated`/`projection` display as Estimated; every other unpaid obligation displays as Expected. A certainty value of `actual` never promotes an unpaid item to actual cash. Received/paid items are excluded.
- `Expense` records are maintained for expense and profitability analysis; they are not added on top of financial obligations because they can represent the same scheduled payable. Scenario-only costs are explicitly Estimated.
- Historical bank transactions (including B-01 and B-02) are not future inflows; they are already reflected in the opening balance. The O-102 disputed PKR 500 courier deduction is never assumed to be cash received.
- Scenario overrides move/change an existing expected receivable rather than copy it, and can add one scenario-only expense. They are in-memory what-if values and do not write to the business snapshot.
- A PKR 25,000 low-balance threshold is a planning warning, not a financial guarantee. Negative projected cash is called out separately.

## Profitability calculations

Sales mix: shirts contribution 1,000 at 50%; trousers 1,500 at 30%; jackets 2,500 at 20%. Weighted selling price 3,500; weighted variable cost 2,050; weighted contribution 1,450; contribution margin ratio 1,450 / 3,500 ≈ 41.43%. Fixed monthly costs 130,000. Break-even = 130,000 / 1,450 ≈ 89.66 equivalent units, ceil 90; exact mix 45/27/18 yields revenue 315,000, contribution 130,500, operating profit 500. Target profit 100,000: (130,000+100,000)/1,450 ≈ 158.62 (159 theoretical); exact mix factor requires 160 units (80/48/32), revenue 560,000, contribution 232,000, operating profit 102,000. State theoretical equivalent units are not fractional physical products.

## Phase 6 Profitability Lab semantics

- Product unit contribution is selling price less any entered per-unit discount and less purchase, packaging, delivery, COD/payment fee and other variable costs. Effective selling price is list price less discount; per-product contribution margin is contribution divided by effective selling price.
- The Ahsan demo has no separate COD/payment fee or per-product discount values. Those what-if fields therefore default to zero. If a COD/payment fee has already been included in Other variable, do not enter it a second time as a separate fee. Existing product costs are taken as recorded and not supplemented with inferred fees.
- Product selection and mix percentages determine weighted average selling price, variable cost and contribution. If selected mix percentages do not sum to 100%, the calculator normalizes them proportionally and shows the entered total.
- Break-even equivalent units = monthly fixed expenses / weighted contribution per equivalent unit. The displayed whole-unit threshold rounds upward; break-even revenue uses the theoretical equivalent units and is rounded to the nearest paisa.
- Target-profit equivalent units = (monthly fixed expenses + target operating profit) / weighted contribution; display the theoretical value and the rounded-up whole-unit requirement.
- Margin of safety uses planned monthly units minus theoretical break-even equivalent units; percentage is relative to planned units. Operating profit at plan is planned units × weighted contribution − monthly fixed expenses.
- The saved Ahsan defaults use 50% / 30% / 20%, PKR 130,000 monthly fixed expenses, PKR 100,000 target profit and 160 planned units. The resulting break-even is 89.66 theoretical / 90 whole units; break-even revenue is PKR 313,793.10; target is 158.62 theoretical / 159 whole units. At the exact 90-unit mix (45 shirts / 27 trousers / 18 jackets), revenue is PKR 315,000, contribution PKR 130,500 and operating profit PKR 500. To preserve an exact 50/30/20 mix while meeting at least 159 units, use 160 units (80/48/32): revenue PKR 560,000, contribution PKR 232,000 and operating profit PKR 102,000.
- All page edits are local simulations. No modified product or expense values are saved to the shared business data.

## Phase 7 Karobar Score semantics

- This Business Readiness Index is an explainable, record-based business review. It is not an official credit score, creditworthiness assessment, loan-eligibility decision or performance guarantee. Demo values are fictional; saved records are not independently verified.
- Original weights: settlement reconciliation 25%, cash reserve strength 25%, profitability 20%, receivables health 15%, and financial record completeness 15%. Each valid component is scored 0–100.
- At least three valid components are required before showing a combined index. If a category lacks the minimum records to calculate it, its score and applied weight remain unavailable. It is excluded, never assigned zero. Remaining original weights are divided by their available-weight total so the included shares add to 100%.
- Settlement reconciliation is the value of PKR allocations (capped per transaction at the recorded bank credit) divided by expected settlement value for dispatched orders, capped at 100. It requires positive dispatched-order expectations, courier-reported settlement value and at least one PKR bank credit. Open issues and the three stage totals are shown as context.
- Cash reserve strength uses the recorded actual opening cash divided by recorded monthly fixed expenses, expressed as months of coverage; the displayed indicator scales linearly to a three-month reference (0–100). It requires both values. It is not a verified bank balance or liquidity guarantee.
- Profitability uses the simple average active-product contribution margin from recorded PKR selling prices less purchase, packaging, delivery and other variable costs. The indicator scales linearly from 0 at break-even to 100 at a 50% average margin, capped to 0–100. It requires at least one active product with a positive price and valid non-negative recorded costs. Unrecorded discounts, payment fees, returns and taxes are not inferred.
- Receivables health is 100 × (recorded outstanding receivable value not overdue / total recorded outstanding receivable value). Invoice outstanding = max(0, invoice total − paid amount); draft/cancelled, paid and invoices without due-date evidence (unless explicitly overdue) are excluded. Received, zero, or non-PKR scheduled receivables are excluded. Due dates and overdue status are compared with the business snapshot date. Linked invoices and scheduled obligations are not counted twice. It requires a positive assessable outstanding balance and does not predict customer payment.
- Financial record completeness counts the six disclosed record groups present: product prices/costs, orders and order items, courier settlement reports, PKR bank credits, monthly fixed expenses, and invoices or scheduled receivables. Score = present groups / 6 × 100. A business profile is required for this category.
- Category status labels: strong ≥75, developing ≥50 and <75, needs attention <50. Scores, applied weights, source evidence, missing information and practical next steps are displayed per category. This threshold language is descriptive, not an external benchmark.
- The score is recalculated from shared business records when the page loads; it does not persist a separate score or mutate business records.
- **Settlement drivers:** the required evidence is dispatched-order expected net, courier-reported net for those orders, PKR bank credits and traceable allocations. More of expected value allocated to recorded credits improves the indicator; outstanding gaps or deductions reduce the ratio. It is unavailable without positive dispatched expectations, positive courier reports, or a PKR credit. Allocations are linked to relevant orders/settlement lines and capped at each credit amount so unrelated or over-allocated credits cannot inflate the result.
- **Cash-reserve drivers:** evidence is a received PKR `opening-cash` obligation plus positive monthly fixed costs from shared expense records (or the shared profitability plan when expenses are absent). More months of coverage improve the score up to the three-month reference; lower or negative recorded cash reduces it. It is unavailable if an actual opening balance or positive fixed-cost baseline is absent/invalid.
- **Profitability drivers:** evidence is at least one active PKR product with positive price and non-negative recorded purchase, packaging, delivery and other variable costs. Higher average product contribution margin improves the indicator; break-even/negative margins reduce it. Active products with incomplete/invalid records are omitted and called out; the component is unavailable if no active product qualifies. Separate unrecorded discounts, payment fees, returns and taxes are not inferred.
- **Receivables drivers:** evidence is a positive outstanding PKR invoice or scheduled receivable with a due date (or an explicit overdue invoice status). A larger share current/not overdue improves the score; overdue outstanding value reduces it. Paid, received, draft, cancelled, zero, non-PKR and undated invoice balances without explicit overdue status are not counted. It is unavailable if there is no positive assessable balance.
- **Completeness drivers:** evidence is a business profile and the six record groups listed above. Adding valid core groups increases the fraction; missing groups reduce it. It is unavailable without a business profile; with a profile, zero present groups is a valid measured zero rather than missing data.

## Phase 8 FXTRACE seed

Fictional record: invoice USD 1,000; fee USD 25; net USD 975; bank PKR 270,000; benchmark PKR 280/USD; realized rate 270,000/975 ≈ 276.92 PKR/USD; benchmark value PKR 273,000; illustrative difference PKR 3,000. The demo ePRC reference is `FICTIONAL-DEMO-PLACEHOLDER`; it is not official or issued. The benchmark is fictional and the difference is not a guaranteed loss or gain.

## Phase 8 FXTRACE semantics

- Supported foreign invoice currencies are USD, EUR, GBP and AED; receiving bank credit is PKR. Each supported currency uses two decimal minor units. A provider fee must use the invoice currency and cannot equal or exceed the gross invoice amount.
- Money is stored as integer cents/paisa. A rate is stored as integer PKR paisa per one foreign currency unit. Net payout = gross invoice minor units − provider-fee minor units.
- Realized rate in stored rate units = round(bank-credit PKR minor units × 100 / net-payout foreign minor units). Display as PKR per foreign currency unit to two decimal places.
- Benchmark value in PKR minor units = round(net-payout foreign minor units × benchmark-rate PKR minor units per unit / 100). Difference = benchmark value − actual PKR bank-credit minor units. Positive means actual credit is below the entered benchmark value; it is not a guaranteed loss or an official exchange-rate comparison.
- Invoice, fee and provider details can be saved before a bank credit arrives. A missing bank credit makes realized rate and benchmark difference unavailable; a recorded zero is distinct from missing. Benchmark value can still be shown when a valid benchmark exists.
- Benchmark date/source and payout/credit dates are kept distinct. Provider/bank references, notes, supporting-document reference strings and an ePRC reference/status are manually entered. The module does not upload documents, issue ePRCs, or call a bank, provider or regulator.
- The editable FXTRACE form updates the existing `ExportInvoice`, `FXPayout`, `PRCRecord` and `EvidenceDocument` shared stores. Deleting an invoice removes its linked payout and ePRC register record and unshared linked evidence; no module-private financial totals are created.

## Status and currency semantics

Order, invoice and settlement statuses are distinct. Invoice states include draft, issued, unpaid, partly paid, paid, overdue, cancelled. An invoice status never substitutes for bank/courier evidence. Cash flow certainty is explicit. Never sum USD with PKR without an explicit rate.

## Shared-data persistence and catalogue migration

The shared data is stored in IndexedDB database `karobar-iq`, schema version 10. Object stores include `importFxPayments` alongside the business stores listed in `src/services/database.ts`. The outgoing FX store is added by a versioned upgrade and optional in JSON backup format v2; legacy backups normalize it to an empty list. Records use `id` as their key and are replaced together through a single read/write transaction.

The data layer uses integer minor units: PKR paisa and cents for supported foreign currencies. Purchase orders and landed-cost entry currently accept PKR only. `SharedBusinessData` is the only backup snapshot shape; modules should read these stores rather than create private copies. A JSON backup contains `format: karobar-iq-backup`, a format version, creation timestamp, business name, and the complete shared data snapshot.

Database upgrades from pre-version-7 records create a deterministic default variant and location balance for each legacy product, then backfill historical order items, invoice lines, stock movements and cost history without removing the original parent product or changing its record IDs. The upgrade validates and writes within the IndexedDB version-change transaction; failure aborts the transaction so the old version and data remain intact. Legacy backups are normalized with the same idempotent migration.

## Core entity names

- **BusinessProfile**: one named business, base currency and snapshot context.
- **Customer**: customer identity; demo uses one fictional aggregate for COD demonstrations.
- **Product / ProductCostHistory**: current product economics and dated cost provenance.
- **StockMovement**: reservations, dispatches, releases, returns and adjustments with idempotent source keys.
- **Order / OrderItem**: order totals and product-level quantities linked to shared products.
- **Invoice / InvoiceLine**: later invoice structure; an invoice never proves receipt or changes stock independently.
- **PaymentRecord**: explicit payer, method, date and amount evidence.
- **CourierSettlementLine / SettlementBatch**: order or batch courier reporting stage.
- **BankTransaction / BankAllocation**: actual credits and many-to-many allocations.
- **Expense / FinancialObligation**: dated fixed costs and cash-flow obligations.
- **ExportInvoice / FXPayout**: foreign invoice and eventual PKR credit records.
- **PRCRecord / EvidenceDocument**: register placeholders and supporting evidence; no official status is assumed.
- **ImportBatch**: future file import provenance and status.
- **ReconciliationIssue**: separate courier-to-order and bank-to-courier findings to prevent double counting.
- **ProfitabilityPlan / CashFlowScenario**: shared exact-demo planning snapshots for Profitability Lab and Cash Flow Radar. These keep fixed costs, weighted mix, target profit, base closing cash and stress-case inputs in the common snapshot rather than in module-private values. Profitability Lab uses the saved plan as baseline and computes from shared product/expense records; edits are simulations only. Cash Flow Radar derives daily balances from shared cash obligations and applies scenario changes without persisting user edits.

## Phase 3 implementation

Products and customers are mutable shared records. Orders contain a customer reference, discount, shipping, gross total and separate order items. Creating a confirmed order reserves stock and creates reservation movements. Dispatch creates one dispatch movement and reduces physical stock; re-dispatching the same order does not reduce stock again. Cancellation before dispatch creates a release movement. A sellable return adds physical stock; a damaged return creates an evidence movement only.

Invoices are separate records linked to an order. Unique invoice numbers are generated from the saved invoice sequence. Each invoice line references the order product and preserves description, quantity, price and discounts. `paidMinor` is updated only by manual payment evidence or an explicit full-payment operation. Issued, printed or draft invoices do not prove payment.

## Phase 3 stock and invoice semantics

Manual product creation and physical-stock edits create `StockMovement` records of kind `adjustment`. Confirmed orders create reservation movements; dispatch creates a source-keyed dispatch movement and reduces physical stock once; cancellation creates a release movement for pre-dispatch reservations; sellable returns create sellable-return movements and increase stock; damaged returns create damaged-return movements and do not increase stock.

`Invoice.manualTaxMinor` is a manually entered PKR amount. It updates the invoice total but does not establish tax or legal compliance. Invoice printing is a browser print/PDF output and is explicitly not proof of payment or official tax documentation.

## Import provenance

`ImportBatch` preserves file name, format, size, target, worksheet, header row, imported time, row counts and rejected-row reasons. Imported CourierSettlementLine and BankTransaction records preserve `sourceImportId`, `sourceWorksheet` and `sourceRow`. Duplicate detection uses stable references and amounts before writes; it does not silently merge or overwrite an existing record.
