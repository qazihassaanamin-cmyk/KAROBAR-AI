# KAROBAR IQ — End-to-End Business Flows

Every business event has **one source of truth**. Derived views (Shop Overview, Khata, Profitability Lab, Cash Flow Radar, Karobar Score, Exports) compute from those authoritative records without creating duplicate financial entries.

> **Implementation boundary (2026-12-19):** The flows below document implemented foundations, not a production release certification. Workstream F adds source-derived cash events, an actual profit bridge, outgoing FX records, and Nisa fixture tests. Browser acceptance and full connected business workflows remain unverified. See `docs/ROADMAP.md`.

---

## 1. Purchase-to-Stock & Landed Cost Flow

```text
Supplier Profile ──▶ Purchase Order (draft/ordered) [NO stock increase]
                         │
                         ▼ (Partial or full shipment arrives)
                    Goods Receipt (GRN)
                         ├──▶ Source-keyed stock movement (+good received units to on-hand once)
                         ├──▶ Quarantine if damagedQty > 0 (never sellable)
                         └──▶ Updates moving weighted-average cost on ProductVariant
                         │
                         ├──▶ Optional landed cost allocation (PKR; value/qty/weight/manual)
                         │       └──▶ Updates variant costs and cost history, not stock
                         ▼ (At most one bill linked to a receipt; never re-adds stock)
                    Supplier Bill
                         └──▶ Creates Supplier Khata payable only
                         │
                         ▼
                    Supplier Payment / Allocation
                         ├──▶ Reduces Supplier Bill outstanding & Khata balance
                         └──▶ Records payment evidence; no purchase receipt is posted
```

Purchase returns record the returned variant, location and quantity, reduce on-hand stock, and may create a supplier credit-note adjustment against a linked bill. Bills/payments do not automatically create or settle a Cash Flow Radar obligation. The current purchasing interface records PKR costs; it does not convert foreign supplier amounts.

## 2. FXTRACE and foreign procurement

Incoming foreign export invoices can link to an originating shop order and retain expected PKR payout separately from actual bank credit. Cash Flow Radar includes the dated expected value once and replaces it with the actual credit when recorded. Outgoing `ImportFxPayment` rows retain foreign principal/fees, recorded conversion rates, PKR debit, customs/freight, supplier bill/PO/receipt links, and optional SKU landed-cost allocation. Currency conversion is never implicit. FX purchasing is a new, explicit remittance record; standard PO and landed-cost forms remain PKR-oriented.

For implemented incoming FXTRACE calculations and limits, see the FXTRACE section below and `docs/DATA_DICTIONARY.md`.

---

## 3. POS Sale (Atomic Counter Transaction)

1. Cashier opens a `CashDrawerSession` with opening cash and optional staff attribution.
2. Scans barcode or searches SKU/product name → selects exact `ProductVariant` and verifies `available` at the active location.
3. Applies item/order discounts and attaches a customer or quick-creates one; walk-in remains selectable.
4. Collects one or split manual tenders (`cash`, `card`, `bank_transfer`, `mobile_wallet`, `credit`) with optional slip references. These are recorded tenders, not a payment gateway capture.
5. **Atomic Post:**
   - Creates shared `Order` (`channel: 'pos'`, `status: 'confirmed'`, `fulfilmentStatus: 'dispatched'`) + `OrderItem`s (`variantId`, SKU, line totals) and staff attribution.
   - Creates source-keyed `StockMovement`s reducing physical stock once; retries with the same idempotency key return the original order instead of posting again.
   - Creates `OrderTender` entries; immediate tenders create manual `PaymentRecord`s, while credit creates a customer debit note. No gateway is implied.
   - Generates an invoice/receipt reference and lines; the receipt preview freezes its item/tender totals before the cart clears.
   - Assigns tenders to the open drawer session so close calculates opening + cash tenders and variance against counted cash.

---

## 4. Online / COD Order → Courier Settlement → Bank Reconciliation

1. Order enters via `whatsapp`, `instagram`, `website`, `marketplace`, `cod`, or `wholesale`.
2. `confirmed` → creates idempotent `reservation` movement (`reserved += qty`).
3. `dispatched` → releases reservation and deducts physical stock once (`dispatch`). COD orders are **not** marked as cash received.
4. Courier statement imported via `importService` (CSV/XLSX/XLS preview → confirm) → creates `CourierSettlementLine`s + `ImportBatch`.
5. `runMatching` (`src/domain/matching.ts`) deterministically matches Order → Courier Line (`order_id` → `tracking_number` → `consignment_number`, with amount-only held in review) and Courier Line → Bank Credit (`settlement_reference`, amount held in review).
6. Courier rate card (`src/domain/courierFees.ts`) compares expected fee vs. actual fee; missing rate cards report `unavailable` (never 0).
7. Discrepancies remain separated by stage:
   - `Order Expected Net − Courier Reported Net` = Courier Fee Variance / Unexpected Deduction (not scheduled as guaranteed cash).
   - `Courier Reported Net − Bank Allocated` = Bank Settlement Outstanding (eligible for expected near-term receipt in Cash Flow Radar).
8. When the bank credit is allocated (`BankAllocation`), the corresponding expected COD inflow in Cash Flow Radar is cleared so cash is never double-counted.

---

## 5. Customer Return, Inspection, Refund & Exchange

1. User opens the original sale and selects returned line/variant and quantity (full or partial).
2. Inspection classifies each unit:
   - **Sellable:** creates source-keyed `sellable_return` `StockMovement` (+`onHand`) only after inspection; refreshed variant/parent balances reflect the restored sellable stock.
   - **Damaged / Write-off:** creates `damaged_return` movement and increments `damagedQuarantined`; zero-refund damaged return is marked `written_off` and is never sellable stock.
3. Refund/credit creates a linked ledger credit note and, when a refund method is supplied, a reversal `PaymentRecord`; cash refunds can be assigned to a drawer session. Retrying the same return key returns the original return and does not duplicate stock or payment effects.
4. Exchange links the return to an `exchangeOrderId` in the sale-return record; issuing the replacement order remains a separate order action, with price difference handled through that order.

---

## 6. Document Verification Inside Operations

1. Upload JPG/JPEG/PNG/WebP/PDF (≤10 MB, magic-byte + SHA-256 hash check) on purchase bill, expense, courier statement, or payment.
2. Original binary blob is stored unchanged in `documentBlobs`.
3. Suggestive extraction populates draft fields (`needs_review` or `flagged` if errors/duplicates exist).
4. **Human confirmation gate:** Only after `confirmedByUser = true` with zero blocking errors does status become `verified`. Linking to an existing bill/expense never creates a duplicate record; posting a new expense is allowed only once from a `verified` document.

---

## 7. FXTRACE Incoming Export Payout

1. Export invoice (`USD`/`EUR`/`GBP`/`AED`, e.g., `EX-204` USD 1,000 − USD 25 fee = USD 975 net) is recorded separately from domestic PKR retail sales.
2. Expected PKR credit (`PKR 270,000` on 22 Dec) appears **once** in Cash Flow Radar as an expected inflow.
3. User records benchmark (`PKR 280/USD` → `PKR 273,000` benchmark value; `PKR 3,000` indicative difference). Realized rate remains `unavailable` until bank credit is recorded.
4. When PKR bank credit arrives (`PKR 270,000`), realized rate computes (`270,000 / 975 = PKR 276.92/USD`), fee total remains separate from FX-rate difference, and the expected cash-flow item is replaced by the actual bank receipt.

## 8. Workstream F source-derived finance views

1. Cash Flow Radar starts with the recorded opening cash and unpaid financial obligations. When no linked obligation exists, it derives customer invoice balance after allocations, supplier bill balance after allocations, courier-reported amount remaining after bank allocations, recurring template occurrences not already generated, and FX payout events. A future matched bank credit appears as `Actual` and reduces the expected courier amount; a historical credit is not added to opening cash again.
2. The page supports 30/60/90-day horizons. Baseline and in-memory scenario use the same event sources. A linked bill, PO schedule or FX remittance must point to the same economic obligation; no invoice or revenue is treated as received cash without settlement evidence.
3. Profitability Lab retains the tested weighted contribution and break-even model and adds a separate actual bridge from order lines, linked sale returns, stock cost evidence, explicit fees, expenses and damaged movements. Its cost basis and coverage are shown; unknown handling/payment fees are not assumed. Results can be inspected by parent product, SKU, category and channel.
4. Outgoing FX edits replace their stable linked cost-history rows. One remittance can link to its supplier bill, PO and receipt; PKR landed-cost shares include converted debit and entered customs/freight, while foreign-currency amounts remain foreign. The current UI supports one optional SKU allocation row per remittance; partial and pooled FX allocations remain a follow-up.
5. Karobar Score keeps original weights and exposes methodology version `1.0.0`; its evidence and missing-data behavior remain unchanged.
