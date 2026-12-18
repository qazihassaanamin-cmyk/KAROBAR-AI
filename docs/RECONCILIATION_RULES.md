# KAROBAR IQ — Reconciliation Rules (Automated Matching)

The matching engine is a **pure, deterministic function** in `src/domain/matching.ts` (`runMatching`). It never uses AI, never over-allocates, and never double-counts. It builds on the existing Settlement Detective records (`orders`, `courierSettlementLines`, `bankTransactions`, `bankAllocations`) and adds `matchAuditLog` for traceability.

---

## 1. Inputs

- **Orders**: `id`, optional `trackingNumber`, `consignmentNumber`, `courierPartner`, `dispatchDate`, `deliveryDate`, `currency`, `expectedNetSettlementMinor`, `status`, `returnStatus`.
- **Courier settlement lines**: `courierName`, optional `orderId`, `trackingNumber`, `consignmentNumber`, `settlementReference`, `settlementDate`, `expectedNetMinor`, `reportedNetMinor`, `actualCourierFeeMinor`, `currency`.
- **Bank transactions**: `bankReference`, `postedAt`, `amountMinor`, `currency`, `direction`, optional `settlementReference`.
- **Allocations**: `bankTransactionId`, `courierSettlementLineId?`, `orderId?`, `allocatedMinor`, `allocationType`, `matchRule?`, `matchStatus?`, `explanation?`.
- **Config**: `dateToleranceDays` (default 3), `allowAmountMatching` (default true).

## 2. Stage 1 — Order ↔ courier settlement line

Priority order (first rule that yields a **unique** result wins):

1. **`order_id`** — exact match of `line.orderId` / order id.
2. **`tracking_number`** — exact match of normalized tracking number.
3. **`consignment_number`** — exact match of normalized consignment Number.

- A unique identifier match is **auto-confirmed** (`confidence: 'auto_confirmed'`) and its rule and matched field are recorded.
- If an identifier matches **more than one** order → an `ambiguous_order` review candidate is created (not auto-confirmed).
- Only if `allowAmountMatching` is enabled and no identifier matched: a **unique** amount match becomes a review candidate (`needs_review`), never auto-confirmed. Matching more than one order by amount → `ambiguous_order` review candidate.
- No match → `unmatched_courier` candidate and the line is listed as unmatched.

## 3. Stage 2 — Courier settlement line ↔ bank credit

1. **`settlement_reference`** — a bank credit whose `settlementReference` uniquely matches a line's `settlementReference` (or batch id without the `batch-` prefix) is auto-confirmed, allocated up to `min(bank remaining, line remaining)`.
2. **Amount candidate (review only)** — when no reference matched, a bank credit that exactly equals the remaining amount of one courier line, or is less than one line's remaining amount (possible partial), is added to the review queue as `ambiguous_bank`; it is **not** auto-allocated.
3. Bank credits that still have a remaining balance are listed in `unmatchedBankTransactions`; courier lines with a remaining unpaid balance are listed in `unpaidCourierLines`.

## 4. Safety rules enforced

- **No over-allocation**: an allocation cannot exceed the bank transaction's unallocated balance, and (in `settlementRepository`) cannot exceed the courier settlement line's remaining unallocated reported amount.
- **No double counting**: auto-matching skips a `(bankTransactionId, courierSettlementLineId)` pair that is already allocated; running `applyAutomaticMatches()` repeatedly does not duplicate allocations.
- **No cross-currency matches**: allocations require matching currencies (`line.currency === bank.currency`); cross-currency requires explicit conversion (not supported by the engine).
- **Existing allocations are never modified** by the automatic engine; only new allocations are added by it.
- **Manual correction requires a reason** and writes an audit entry (`matchAuditLog`) with previous and new values.

## 5. Applying matches

`applyAutomaticMatches(config)` persists only `auto_confirmed` bank matches as `BankAllocation` rows (`allocationType: 'auto'`, `matchRule`, `matchStatus: 'auto_confirmed'`, `explanation`) and writes a `matchAuditLog` entry (`action: 'auto_match'`). Ambiguous candidates stay in the review queue.

## 6. Manual correction & audit

`correctBankAllocation(allocationId, changes, reason)` re-validates the allocation against bank and courier-line remaining balances (excluding itself), stores `correctedFrom`, `correctionReason`, `correctedAt`, sets `matchStatus: 'corrected'`, and appends a `correct` entry to `matchAuditLog`. Removing an allocation records a `remove` entry.

## 7. Courier fee & return variance

Expected courier fees are calculated from configurable **rate cards** by courier partner and effective date (`src/domain/courierFees.ts`); no courier prices are hardcoded. A missing applicable rate card yields **expected = unavailable** (never zero). See [`FINANCIAL_CALCULATIONS.md`](FINANCIAL_CALCULATIONS.md).
