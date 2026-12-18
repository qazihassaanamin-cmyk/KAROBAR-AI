# Import Formats

**Status:** Implemented as a shared standard-import workflow for Phase 4. Provider-specific custom formats are not automatically supported.

## Accepted files

- `.csv` via PapaParse.
- `.xlsx` via SheetJS Community Edition.
- `.xls` via SheetJS Community Edition.
- Initial limit: 10 MB.
- File extension and real file-content checks are both used. Formula-bearing Excel worksheets and VBA/macro workbooks are rejected; formulas are not evaluated.

## Standard courier settlement template

Required for preview: `order_id`, `reported_net`, `currency`. Recommended: `expected_net`, `courier_name`, `settlement_date`, `batch_reference`. Amounts are PKR decimal values in the file and converted to integer PKR paisa internally. Existing order expected nets are available as a fallback when `expected_net` is not mapped.

## Standard bank transaction template

Required: `bank_reference`, `posted_date`, `amount`, `currency`, `direction`. `direction` must be `credit` or `debit`. References are preserved as text. Only PKR imports are accepted in the initial standard workflow.

## Standard download templates

1. **Orders:** `order_id`, `order_date`, `customer_reference`, `product_sku`, `quantity`, `unit_price`, `currency`, `discount`, `shipping`, `order_status`.
2. **Courier settlements:** `order_id`, `expected_net`, `reported_net`, `currency`, `courier_name`, `settlement_date`, `batch_reference`.
3. **Bank transactions:** `bank_reference`, `posted_date`, `amount`, `currency`, `direction`.

The templates preserve leading-zero references as text. Amount columns are decimal rupees in the file and become integer PKR paisa inside the app. Only the courier and bank targets are implemented in the initial live import UI; orders have a documented standard template for later import activation without changing the shared import pipeline.

## Reconciliation stages

Courier and order differences remain separate from bank and courier differences. The demo Rs 500 on O-102 is an unexpected courier deduction; the demo Rs 250 on O-103 is a bank outstanding balance. A final expected-minus-bank difference of Rs 750 does not add the Rs 250 a second time. A disputed courier deduction is not a confirmed future receipt.

## Preview and confirmation

The user selects the worksheet, header row and source-column mapping, then sees row numbers, accepted/rejected/duplicate status and validation errors. Confirm writes accepted rows and an ImportBatch with file name, format, size, worksheet, header row, row counts and source references. Cancel makes no changes. Invalid rows are retained in the preview but are not silently saved.
