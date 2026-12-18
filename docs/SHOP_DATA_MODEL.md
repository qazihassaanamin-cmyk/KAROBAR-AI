# KAROBAR IQ — Shop Data Model & Migration Plan

**Database:** IndexedDB `karobar-iq` (schema version `7`; see `STORE_NAMES` in `src/services/database.ts` for the authoritative current store list).
**Validation:** Zod schemas in `src/services/backup.ts` (`BACKUP_FORMAT = 'karobar-iq-backup'`).
**Money & Currency:** Integer minor units (`*Minor`, e.g., PKR paisa, USD/EUR/GBP/AED cents) with explicit currency codes. Never sum across currencies without an explicit user-recorded conversion rate.

---

## Source-verified implementation boundary (2026-12-18)

The persisted entities listed below describe the current local, single-business snapshot. A typed or planned entity is not evidence that its UI workflow or cross-module posting is complete. There are no persisted `StockCount`/`StockTransfer` workflows, customer/product segment snapshots, outgoing import-FX records, unified `AuditEvent` store, cloud workspace/member model, or conversation-thread records. POS session attribution uses the current cash-drawer/session model; do not infer staff management or full shift accounting from the types alone. Purchase values and landed-cost entry are currently PKR-only.

Current automated validation: `npm test` passed (205 Vitest tests plus 8 Node Copilot tests) and `npm run lint` passed on 2026-12-18. `npm run build` failed with 20 TypeScript errors in `src/tests/posRepository.test.ts`; browser and deployed checks remain unverified. See `docs/ROADMAP.md` for the current audit status.

## 1. Persisted Entities (Implemented in `src/types/data.ts`)

Currently persisted in `SharedBusinessData`:
- **Workspace:** `businessProfiles` (`BusinessProfile`, single-profile currently enforced).
- **Catalogue & Stock:** parent-summary `products`, sellable `productVariants`, per-location `locations` and `stockBalances`, `productCostHistory`, `stockMovements`.
- **Purchasing:** `purchaseOrders`, `purchaseOrderLines`, `goodsReceipts`, `goodsReceiptLines`, `landedCostAllocations`, `purchaseReturns`.
- **Sales & Billing:** `customers`, `orders`, `orderItems`, `invoices`, `invoiceLines`, `paymentRecords`.
- **Reconciliation & Couriers:** `courierSettlementLines`, `settlementBatches`, `bankTransactions`, `bankAllocations`, `reconciliationIssues`, `courierPartners`, `courierRateCards`, `matchAuditLog`.
- **Khata & Cash Flow:** `suppliers`, `supplierBills`, `paymentAllocations`, `ledgerAdjustments`, `recurringObligations`, `expenses`, `financialObligations`, `cashFlowScenarios`, `profitabilityPlans`.
- **FXTRACE:** `exportInvoices`, `fxPayouts`, `fxPayoutAllocations`, `prcRecords`, `evidenceDocuments`.
- **Documents & Imports:** `sourceDocuments`, `documentBlobs`, `importBatches`.

---

## 2. Current Workstream C Model and Remaining Targets

### 2.1 Workspace & Locations
- `Location`: `{ id, name, kind ('shop' | 'warehouse' | 'stockroom'), isDefault, active, createdAt, updatedAt }`. `businessId` is not present because the current local snapshot supports one business profile.
- `StaffMember` / `Role` (local attribution): `{ id, name, role, active }` for POS cashier and audit attribution.

### 2.2 Parent Products & Variants
- `Product` remains a legacy-compatible parent summary: `{ id, name, sku, sellingPriceMinor, purchaseCostMinor, packagingCostMinor, deliveryCostMinor, otherVariableCostMinor, openingStock, physicalStock, reservedStock, reorderLevel, active, description?, category?, brand?, defaultSupplierId?, season?, tags[], imageUrls[] }`.
- `ProductVariant` (Sellable SKU & stock-bearing unit):
  - `id`, `productId`, `displayName` (e.g. `"Black / Medium"`), `attributes` (`{ size?, color?, style?, material?, pack? }`)
  - `sku` (unique within business, case-insensitive check), `barcode?` (GTIN/EAN/internal scannable code, separate from SKU; duplicates flagged)
  - `currency` (`'PKR'`), `sellingPriceMinor`, `purchaseCostMinor`, `packagingCostMinor`, `deliveryCostMinor`, `otherVariableCostMinor`, `landedCost?`, `costMethod` (`'moving_weighted_average' | 'fifo_estimate' | 'manual_standard'`)
  - `weightGrams?`, `taxCategory?`, `manualTaxRateBps?`, `reorderLevel`, `preferredSupplierId?`, `active`, `provenance`, `updatedAt`
- `ProductCostHistory`: dated variant cost and landed-cost records. A separate price-history entity is not currently implemented.
- `StockBalance`: `{ id, variantId, locationId, onHand, reserved, incoming, inTransit, damagedQuarantined, returnedAwaitingInspection, updatedAt }` (always satisfies `available = onHand - reserved`).
- `StockMovement` adds optional `variantId`, `locationId`, `unitCostMinor?`, `sourceKey`, and purchase receipt/damaged receipt/return kinds. Transfers and count-adjustment workflows are not implemented.
- `StockCount` / `StockCountLine` & `StockTransfer` / `StockTransferLine` for cycle counts and inter-location transfers.

### 2.3 Purchasing & Receiving
- `PurchaseOrder`: `{ id, poNumber, supplierId, locationId, orderDate, expectedDate?, status ('draft' | 'ordered' | 'partially_received' | 'received' | 'cancelled'), currency, expectedShippingMinor, expectedOtherCostMinor, notes?, provenance, createdAt, updatedAt }`. Current repository entry validates PKR only; a PO changes incoming, not on-hand.
- `PurchaseOrderLine`: `{ id, purchaseOrderId, productId, variantId, orderedQty, receivedQty, unitCostMinor, discountMinor }`.
- `GoodsReceipt`: `{ id, grnNumber, purchaseOrderId?, supplierId, locationId, receivedDate, status: 'confirmed', sourceKey, note?, provenance, createdAt }`.
- `GoodsReceiptLine`: `{ id, goodsReceiptId, purchaseOrderLineId?, productId, variantId, receivedQty, damagedQty, unitCostMinor, allocatedLandedCostMinor, landedUnitCostMinor, discrepancyNote? }`. Goods receipts post idempotently; damaged quantity is quarantined.
- `SupplierBill`: optional `purchaseOrderId` and `goodsReceiptId`; linking a bill creates a payable only and does not change stock. One receipt cannot be linked to duplicate supplier bills.
- `LandedCostAllocation`: receipt/source references, optional bill, category, PKR amount, and allocation method (`by_value`, `by_quantity`, `by_weight`, or `manual`).
- `PurchaseReturn`: links returned variant/location/quantity to a receipt or PO and may link to a supplier bill for a credit-note adjustment. A return decreases stock; it does not delete receipt history.

### 2.4 Unified Orders, POS, Tenders & Returns
- `Order` (extended): `channel` (`'pos' | 'whatsapp' | 'instagram' | 'website' | 'marketplace' | 'cod' | 'wholesale' | 'export'`), `locationId`, `cashierId?`, `posSessionId?`, `status` (`'draft' | 'confirmed' | 'picking' | 'packed' | 'dispatched' | 'delivered' | 'completed' | 'cancelled' | 'failed_delivery' | 'returned_to_sender' | 'partially_returned' | 'on_hold'`).
- `OrderItem` (extended): `variantId` (with `productId` retained as parent ID), `sku`, `unitCostAtSaleMinor?`.
- `POSSession`: `{ id, locationId, cashierName, openedAt, closedAt?, openingFloatMinor, expectedClosingMinor, countedClosingMinor?, varianceMinor?, status ('open' | 'closed') }`
- `CashDrawerMovement`: `{ id, posSessionId, kind ('cash_in' | 'cash_out' | 'sale' | 'refund'), amountMinor, reason, occurredAt }`
- `Tender` / `PaymentRecord` (extended): `method` (`'cash' | 'card' | 'bank_transfer' | 'mobile_wallet' | 'store_credit' | 'cod' | 'credit'`), `posSessionId?`, `orderId?`, `expectedSettlementDate?`.
- `SaleReturn` / `ReturnLine` / `RefundRecord` / `ExchangeRecord`: links to original `orderId`, tracks inspection (`sellable` vs `damaged_quarantined` vs `write_off`), restock movement, refund tender, and replacement order/line.

### 2.5 Outgoing FXTRACE & Audit
- `FxInvoice` (generalized from `ExportInvoice` or paired with `ImportFxRecord`): `direction` (`'incoming_export' | 'outgoing_import'`), links to `purchaseOrderId`, `goodsReceiptId`, `supplierBillId`, `exportOrderId`, `fxBankEvents[]`, `landedCostSummary`.
- `AuditEvent`: unified append-only log (`id`, `entityType`, `entityId`, `action`, `actor`, `at`, `reason?`, `before?`, `after?`) complementing `matchAuditLog` and `SourceDocument.audit`.

---

## 3. Implemented IndexedDB Migration (Workstream C)

- `DATABASE_VERSION` is `7`; backup format remains version `2` and accepts the new Workstream C arrays as optional fields for backward compatibility.
- Upgrades from pre-version-7 databases create the new stores inside the IndexedDB version-change transaction, read and validate the legacy snapshot, then run the idempotent catalogue migration before writing the variant/location records.
- Each legacy product retains its original ID and historical fields. The migration adds a deterministic default variant and location balance, preserves stock/cost values, and backfills existing order items, invoice lines, stock movements and cost history with variant references.
- If validation or migration fails, the transaction is explicitly aborted; the previous database version and records remain intact. Migration rollback and legacy-backup normalization are covered by `src/tests/retailCatalogue.test.ts`.
- Current purchasing and landed-cost inputs are PKR-only. Foreign supplier remittance, automatic FX-to-purchase links, cycle counts/transfers, and bulk catalogue import/mass edit remain future work; supported foreign currencies in the general backup schema do not imply those purchasing workflows exist.
