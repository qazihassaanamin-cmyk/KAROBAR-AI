# KAROBAR IQ — Khata, Aging, Recurring Obligations & Cash Runway

A customer/supplier sub-ledger (Khata), aging reports, recurring financial obligations and cash-runway planning. Everything is **derived from the existing shared records** — nothing duplicates a financial record.

---

## 1. How existing data is reused

| Feature               | Reuses                                                                                  | Adds                                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Customer Khata        | `Customer`, `Invoice` (`totalMinor`, `paidMinor`, `dueDate`, `status`), `PaymentRecord` | optional `Customer.openingBalanceMinor`/`openingDueDate`, `LedgerAdjustment`                                            |
| Supplier Khata        | `PaymentRecord` (adds `supplierId`), `PaymentAllocation`                                | `Supplier`, `SupplierBill`, `SupplierBill` allocations, `LedgerAdjustment`                                              |
| Payment allocation    | `PaymentRecord`                                                                         | `PaymentAllocation` (payment ↔ invoice/bill, partial allowed)                                                           |
| Aging                 | `Invoice.dueDate`, `SupplierBill.dueDate`, opening due dates                            | derived (not stored)                                                                                                    |
| Recurring obligations | `FinancialObligation` (consumed by Cash Flow Radar)                                     | `RecurringObligation` template; occurrences written as `FinancialObligation` with `recurringSourceId` + `occurrenceKey` |
| Cash runway / buffer  | `BusinessProfile.minCashBufferMinor`, `buildCashFlowForecast`                           | runway fields in the forecast                                                                                           |

## 2. Customer Khata (`src/domain/khata.ts`)

`buildCustomerLedger(data, customerId, asOfDate)` produces a running balance from:

- customer opening balance (positive = customer owes),
- invoices (`customerId` match, excluding draft/cancelled),
- payments linked via `customerId` or via an invoice (`PaymentRecord.sourceKey` = invoice id),
- ledger adjustments (credit note reduces, debit note increases).

Returns opening, invoiced, paid, adjustments, outstanding and overdue amounts, plus every entry with its running balance and aging bucket. An invoice created from an order is linked to the customer via `Invoice.customerId`.

## 3. Supplier Khata

`buildSupplierLedger(data, supplierId, asOfDate)` uses supplier opening payable, `SupplierBill`s, supplier `PaymentRecord`s (`supplierId`) and ledger adjustments. Bill status updates to `partly_paid` / `paid` from allocations. `supplierBillOutstanding(bill, allocations)` = bill amount − sum of allocations for that bill.

## 4. Payment allocation

`allocatePayment(paymentRecordId, targetType, targetId, allocatedMinor)` (in `src/services/khataRepository.ts`):

- Cannot exceed the payment's unallocated balance (`paymentRemaining`).
- Cannot exceed the target's outstanding (invoice `total − paid`, or bill amount − allocations).
- Currency must match.
- Each allocation updates the invoice `paidMinor`/`status` or recomputes the bill `status`.
- `removePaymentAllocation` reverses it, restoring invoice/bill status.
- Duplicate postings are rejected: identical `PaymentRecord` (same reference, amount, date, party) cannot be recorded twice.

## 5. Aging

Buckets (by `dueDate` vs an `asOfDate`, default the business snapshot date):

| Bucket      | Overdue days |
| ----------- | ------------ |
| Not yet due | ≤ 0          |
| 0–7 days    | 1–7          |
| 8–15 days   | 8–15         |
| 16–30 days  | 16–30        |
| 30+ days    | > 30         |

`buildReceivablesAging` / `buildPayablesAging` return per-bucket count, amount and inspectable rows (invoice/bill id, label, due date, outstanding, overdue days). Opening balances appear as their own rows and are bucketed by their opening due date.

## 6. Adjustments & reversals

`addLedgerAdjustment` requires a reason and never deletes history. `reverseLedgerAdjustment` creates an opposite entry (`reversalOf` = original id) instead of deleting the original.

## 7. Recurring obligations (`src/domain/recurring.ts`)

- `RecurringObligation`: name, category (rent/salaries/utilities/advertising/subscription/restocking/other), payee, amount, currency, frequency (weekly/monthly/quarterly/yearly/custom days), start/end date, next due date, status (active/paused/cancelled), notes.
- `generateOccurrences` builds each due date up to a target date, **exactly once**, keyed by `recurringSourceId` + `occurrenceKey` (`recurringId:YYYY-MM-DD`). Re-running `generateRecurringOccurrences` never duplicates an existing occurrence.
- Generated occurrences are standard `FinancialObligation` rows, so they appear automatically in **Cash Flow Radar**.
- `markOccurrencePaid` sets status `paid`; `skipOccurrence` sets `skipped`; `setRecurringStatus` pauses/resumes/cancels the template. Month-end dates are clamped (e.g. Jan 31 → Feb 28).

## 8. Cash Flow Radar additions

`buildCashFlowForecast` now returns `runway`: `lowestBalanceMinor`, `lowestBalanceDate`, `daysUntilNegative`, `runwayDays` (opening cash ÷ average daily outgoing). The low-balance threshold uses `BusinessProfile.minCashBufferMinor` when set (fallback PKR 25,000). Scenario overrides add supplier payment date changes (`supplierObligationId`, `supplierDate`, `supplierDelayDays`) alongside delayed receivables and scenario expenses. Actual opening cash stays labelled Actual; expected obligations/estimated scenario costs stay separate; scenario changes never mutate saved records.

## 9. What is a subledger

This is a customer/supplier **sub-ledger**, not a full double-entry accounting system. Balances are computed from invoices, bills, payments and adjustments; they are not stored as duplicated ledger rows.

## 10. Limits

- Aging uses the business snapshot date unless an `asOfDate` is supplied by a caller.
- Payments are PKR-only in the ledger views.
- Recurring occurrences are generated on demand (no background scheduler); they are idempotent.
