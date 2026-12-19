# KAROBAR IQ — Shop Data Model & Migration Plan

**Database:** IndexedDB `karobar-iq` (schema version `10`; see `STORE_NAMES` in `src/services/database.ts` for the authoritative business-store list. The internal `migrationBackups` store is intentionally excluded from business snapshot replacement and JSON exports.)
**Validation:** Zod schemas in `src/services/backup.ts` (`BACKUP_FORMAT = 'karobar-iq-backup'`).
**Money & Currency:** Integer minor units (`*Minor`, e.g., PKR paisa, USD/EUR/GBP/AED cents) with explicit currency codes. Never sum across currencies without an explicit user-recorded conversion rate.

---

## Source-verified implementation boundary (2026-12-19)

The persisted entities listed below describe the current local, single-business snapshot. A typed or planned entity is not evidence that its UI workflow or cross-module posting is complete. There are no persisted `StockCount`/`StockTransfer` workflows, customer/product segment snapshots, unified `AuditEvent` store, cloud workspace/member model, or conversation-thread records. POS session attribution uses the current cash-drawer/session model; do not infer staff management or full shift accounting from the types alone. Standard purchase-order and landed-cost forms remain PKR-only; outgoing FX remittances are recorded separately by Workstream F.

Current automated validation: `npm test` passed (228 Vitest tests plus 8 Node Copilot tests), `npm run build` passed, and `npm run lint` passed on 2026-12-19. The build reports a large-chunk warning and an ineffective dynamic import in the catalogue page; browser and deployed checks remain unverified. See `docs/ROADMAP.md` for the broader audit status.

## 1. Persisted Entities (Implemented in `src/types/data.ts`)

Currently persisted in `SharedBusinessData`:
- **Workspace:** `businessProfiles` (`BusinessProfile`, single-profile currently enforced).
- **Catalogue & Stock:** parent-summary `products`, sellable `productVariants`, per-location `locations` and `stockBalances`, `productCostHistory`, `stockMovements`.
- **Purchasing:** `purchaseOrders`, `purchaseOrderLines`, `goodsReceipts`, `goodsReceiptLines`, `landedCostAllocations`, `purchaseReturns`.
- **Sales & Billing:** `customers`, `orders`, `orderItems`, `invoices`, `invoiceLines`, `paymentRecords`.
- **Reconciliation & Couriers:** `courierSettlementLines`, `settlementBatches`, `bankTransactions`, `bankAllocations`, `reconciliationIssues`, `courierPartners`, `courierRateCards`, `matchAuditLog`.
- **Khata & Cash Flow:** `suppliers`, `supplierBills`, `paymentAllocations`, `ledgerAdjustments`, `recurringObligations`, `expenses`, `financialObligations`, `cashFlowScenarios`, `profitabilityPlans`.
- **FXTRACE:** `exportInvoices`, `fxPayouts`, `fxPayoutAllocations`, `prcRecords`, `evidenceDocuments`.
- **Workstream F FXTRACE:** `importFxPayments` stores outgoing supplier remittances and references to bills, POs, receipts, and SKU cost allocations. The version-10 migration creates this store empty; backup format v2 accepts the field optionally and normalizes older backups to `[]`.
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
- `Order` (extended): `channel` (`'pos' | 'whatsapp' | 'instagram' | 'website' | 'marketplace' | 'cod' | 'wholesale'`), `staffId?`, `idempotencyKey?`, `notes?`, and shared fulfilment states (`pending`, `picking`, `packed`, `dispatched`, `delivered`, `failed`, `returned`, `cancelled`).
- `OrderItem` (extended): `variantId` (with `productId` retained as parent ID), `sku`, `unitCostAtSaleMinor?`.
- `CashDrawerSession`: `{ id, staffId, openedAt, closedAt?, openingCashMinor, closingCashMinor?, expectedCashMinor?, varianceMinor?, status ('open' | 'closed') }`; expected cash is opening float plus cash tenders assigned to the session.
- `OrderTender` / `PaymentRecord` (extended): `method` (`'cash' | 'card' | 'bank_transfer' | 'mobile_wallet' | 'credit'`), `reference?`, `cashDrawerSessionId?`; immediate tenders create manual payment records, while credit creates a customer debit note. No payment gateway is simulated.
- `SaleReturn`: links to original `orderId`, `orderItemId`, variant and location; tracks inspection (`sellable` vs `damaged`), quantity, refund amount, optional `refundMethod`, `cashDrawerSessionId`, `exchangeOrderId`, `staffId`, and idempotency key. Sellable units restore sellable stock only after inspection; damaged units remain quarantined and a zero-refund damage record is marked written off.

### 2.5 Outgoing FXTRACE & Audit
- `FxInvoice` (generalized from `ExportInvoice` or paired with `ImportFxRecord`): `direction` (`'incoming_export' | 'outgoing_import'`), links to `purchaseOrderId`, `goodsReceiptId`, `supplierBillId`, `exportOrderId`, `fxBankEvents[]`, `landedCostSummary`.
- `AuditEvent`: unified append-only log (`id`, `entityType`, `entityId`, `action`, `actor`, `at`, `reason?`, `before?`, `after?`) complementing `matchAuditLog` and `SourceDocument.audit`.

---

## 3. Implemented IndexedDB Migration (Workstreams C/D/F)

- `DATABASE_VERSION` is `10`; JSON backup format remains version `2` and accepts newer Workstream C/D/F arrays as optional fields for backward compatibility. The version-10 upgrade creates `importFxPayments` while preserving existing stores in `migrationBackups`; catalogue and Workstream D migrations continue to run as before.
- When upgrading any existing database, the version-change transaction first captures all existing business stores in the internal `migrationBackups` store under a source/target schema-version key. The snapshot contains records as they existed before schema changes and is committed atomically with the upgrade. A failed upgrade aborts the transaction, so neither the backup nor partial schema/data changes are committed; the original database version and records remain available for retry or recovery.
- Upgrades from pre-version-8 databases create any missing stores inside that same transaction, read and validate the snapshot, then run the idempotent catalogue migration before writing variant/location and historical-link records. Schema v7 upgrades are backed up before migration validation runs.
- Each legacy product retains its original ID and historical fields. The migration adds a deterministic default variant and location balance, preserves stock/cost values, and backfills existing order items, invoice lines, stock movements and cost history with variant references.
- SKU uniqueness is enforced case-insensitively on new and edited variants. Existing duplicate SKUs are reported for manual correction rather than silently rewritten; ambiguous SKUs cannot be targeted by bulk edits. Barcodes remain separate optional identifiers and duplicate barcode values are reported. CSV bulk edit updates existing variants only; parent metadata editing, exact barcode lookup, and printable SKU labels are also available in the catalogue UI.
- Migration rollback, v6/v7/v8 backup preservation, legacy history-link preservation, bulk-edit validation, and legacy-backup normalization are covered by `src/tests/retailCatalogue.test.ts`;
  POS atomic retry/idempotency, channel attribution, drawer variance and return idempotency are covered by `src/tests/posRepository.test.ts`.
- Standard purchase and landed-cost forms remain PKR-only; Workstream F adds explicit outgoing remittance records without changing those validators. FXTRACE writes PKR converted debit and optional landed-cost history links only from rates supplied by the user. SKU cost-history rows use stable remittance/variant keys; replacing a remittance removes/replaces only its own rows. The outgoing UI currently offers a single optional SKU allocation row per remittance; full multi-line partial/pooled allocation remains a follow-up.
