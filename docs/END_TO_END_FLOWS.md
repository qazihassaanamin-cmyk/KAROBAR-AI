# KAROBAR IQ — End-to-End Business Flows

Every business event has **one source of truth**. Derived views (Shop Overview, Khata, Profitability Lab, Cash Flow Radar, Karobar Score, Exports) compute from those authoritative records without creating duplicate financial entries.

> **Implementation boundary (2026-12-18):** The flows below document intended rules and selected implemented paths; they do not certify every path as end-to-end working. Purchase receiving/costing, settlement matching, Khata calculations, document review, incoming FX calculations and cash-flow scenarios have reusable domain/repository coverage. Automatic cross-module event propagation, full POS refunds/exchanges, outgoing supplier FX, and the complete Nisa Apparel fixture are not verified or are not implemented. See the status matrix in `docs/ROADMAP.md`.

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

## 2. FXTRACE and foreign procurement boundary

FXTRACE currently records incoming foreign-client invoices and Pakistani bank credits. It does not record outgoing supplier remittances or link FX payouts to purchase orders and goods receipts. The purchasing workflow accepts PKR purchase costs and PKR landed-cost allocations only; FX conversion and automatic Cash Flow Radar integration are not implemented. Do not treat any foreign-import example or remittance-to-stock flow from a planning document as a live application capability.

For implemented incoming FXTRACE calculations and limits, see the FXTRACE section below and `docs/DATA_DICTIONARY.md`.

---

## 3. POS Sale (Atomic Counter Transaction)

1. Cashier opens a `POSSession` with opening float.
2. Scans barcode or searches SKU/product name → selects exact `ProductVariant` (verifies `available > 0`).
3. Applies optional item/order discount and attaches/creates customer (or walk-in).
4. Collects single or split tender (`cash`, `card`, `mobile_wallet`, `bank_transfer`, `store_credit`, or `credit`).
5. **Atomic Post:**
   - Creates `Order` (`channel: 'pos'`, `status: 'completed'`) + `OrderItem`s (`variantId`, unit cost snapshot).
   - Creates idempotent `StockMovement`s (`kind: 'pos_sale'`, `sourceKey: pos:${orderId}:${lineId}`) reducing physical stock once.
   - Creates `PaymentRecord` / `Tender` entries + `CashDrawerMovement` for cash tenders.
   - Generates printable receipt / `Invoice`.
   - If tender is `cash`, feeds actual cash; if `card`/`wallet` with deferred settlement, creates expected payout event for Cash Flow Radar; if `credit`, updates Customer Khata receivable.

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

1. User opens original POS or online sale → selects returned variant(s) and quantity.
2. Inspection classifies each unit:
   - **Sellable:** creates `sellable_return` `StockMovement` (+`onHand`), updates net sales & reverses COGS for that unit.
   - **Damaged / Write-off:** creates `damaged_return` / `damaged_write_off` movement; **excluded** from sellable stock and recorded separately as inventory write-off loss in the Profitability bridge.
3. Refund creates a linked `RefundRecord` / negative `PaymentRecord` (or store credit) and updates `CashDrawerMovement` if refunded in cash.
4. Exchange issues replacement variant (`pos_sale` / dispatch movement) and settles only the net price difference.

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
