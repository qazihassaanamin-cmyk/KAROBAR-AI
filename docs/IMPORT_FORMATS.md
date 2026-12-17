# Import Formats

**Status:** Planned for Phase 4. No import is implemented in the Phase 1 preview.

## Supported file types (planned)

- CSV: UTF-8 text with a header row; common Excel-exported UTF-8 CSV should be accepted.
- Excel: `.xlsx` workbook, explicitly choose a worksheet. Do not execute macros or formulas; read cell values only.
- Import source is a user-provided file. No bank or courier connection is implied.

## Normalized datasets

### Orders
Required: `order_id`, `order_date`, `product_sku`, `quantity`, `unit_price`, `currency`, `order_status`. Optional: `customer_reference`, `discount`, `shipping`, `courier_fee`, `payment_status`, `notes`. Multi-item orders may repeat `order_id` on item rows. Validate non-empty IDs, positive integer quantities, valid dates, known currency, and numeric non-negative amounts where appropriate.

### Courier settlement lines
Required: `order_id` or `batch_reference`, `reported_net`, `currency`. Optional: `courier_name`, `settlement_date`, `status`, `reference`. Batch-level records need review and manual allocation; do not guess an order mapping.

### Bank transactions
Required: `bank_reference`, `posted_date`, `amount`, `currency`, `direction` (credit/debit). Optional: `description`, `account_label`. Preserve signed/direction semantics and do not infer a specific order from description alone.

### Expenses (future use)
Required: `date`, `description` or `category`, `amount`, `currency`. Optional: `due_date`, `status`, `recurrence`, `notes`.

## User flow and safeguards

Parse → choose sheet and map headers → show normalized preview, warnings and row-level errors → user confirms → store with import batch/source provenance. Cancel makes no changes. Never silently overwrite existing records. Flag likely duplicates for review; do not delete/merge silently. Validate currencies and dates; do not coerce ambiguous values without user confirmation. Report skipped/error rows and keep original source references. Protect files from oversized or malformed input; no upload to AI services.

## Current limitation

Exact parser dependencies and implementation are decided in Phase 4 after validating project compatibility. This document specifies behavior, not a claim that import currently works.
