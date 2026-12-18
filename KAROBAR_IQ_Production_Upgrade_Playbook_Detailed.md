---
title: "KAROBAR IQ"
subtitle: "Production Upgrade Playbook"
author: "Project working document"
date: "December 2026"
---


**Purpose:** Upgrade the existing KAROBAR IQ application in place. Preserve working functionality, close the important product gaps, remove development/demo wording from the customer-facing product, and deliver the strongest reliable version possible within the remaining competition time.

**Important:** This document is written for two beginners using Kilo Code. Use one workstream prompt at a time. Do not paste every prompt into Kilo at once.

---

# 1. What we are building now

KAROBAR IQ is a connected business operations and financial control workspace for small and growing businesses. It connects sales, inventory, courier activity, bank credits, receipts, customer and supplier balances, expenses, cash planning, product economics and foreign-currency payouts.

The app must help an owner answer practical questions with evidence:

- Which orders have been delivered, settled by the courier and credited to the bank?
- Which payout is missing, short, late, duplicated or incorrectly deducted?
- Which courier partner or fee type is reducing contribution?
- Which expenses have supporting documents, which need review, and which were confirmed by a person?
- Which customers owe money, which suppliers must be paid, and how old are those balances?
- What fixed bills are coming up, and when could available cash fall below the required buffer?
- What is the true contribution of each SKU after fulfilment, payment, return and discount costs?
- How much value was lost to provider fees, bank fees and foreign-exchange spread?
- Which records support the Copilot's answer?

**Product direction:** one workspace, one coherent ledger and evidence model, and connected operating tools. Do not build disconnected mini-apps or duplicate financial calculations in different screens.

Remove the old slogan/tagline from the product and documents. Use the KAROBAR IQ brand name and a clear one-sentence product description instead of a marketing slogan.

# 2. Audit of the uploaded application

The following audit is based on the uploaded `KAROBAR AI.rar`, the source files extracted from it, and `karobar iq updated.docx`. It is a source-code audit, not a successful live production test.

## 2.1 What already exists in the repository

The uploaded source contains a substantial application foundation. These findings are based on source inspection; they are not a claim that every feature passed a live test.

### Application shell

**Already present:** React, TypeScript, Vite, React Router, Tailwind, Lucide and a multi-page business interface.

**Needs attention:** Remove development-stage labels, improve first-run onboarding and production copy, and recheck the interface in a real browser.

### Data and persistence

**Already present:** Shared TypeScript models, IndexedDB through `idb`, repository/service boundaries, JSON backup and restore.

**Needs attention:** Data remains browser-local. There is no sign-in, workspace membership, cloud database or cross-device synchronisation.

### Sales and inventory

**Already present:** Product, customer, order and invoice screens; stock reservation, dispatch, cancellation and return rules.

**Needs attention:** Add supplier/party ledger capability, barcode fields and courier tracking/AWB information. Deepen the order lifecycle and stock reconciliation.

### Imports

**Already present:** CSV, XLSX and XLS parsing; worksheet/header mapping; preview, validation and import provenance.

**Needs attention:** Settlement matching is not yet a robust automatic matching engine. The import page needs a richer order-import workflow, and the installed `xlsx` dependency requires security review.

### Settlement Detective

**Already present:** Order/courier/bank summaries, manual bank allocations, separate courier deduction and bank outstanding findings.

**Needs attention:** Add tracking-number/AWB matching, date/amount tolerance rules, match reasons, candidate review, courier fee components and return-fee variance reporting.

### Cash Flow Radar

**Already present:** Daily 30-day forecast, temporary scenario inputs, low-balance and negative-balance warnings.

**Needs attention:** Add recurring-rule scheduling and generated bill series. Customer/supplier ageing is not yet a full party ledger.

### Profitability Lab

**Already present:** Product contribution, weighted sales mix, break-even, target profit and what-if inputs.

**Needs attention:** Add return-adjusted SKU economics using actual dispatch/return data and a complete landed-cost ledger.

### Karobar Score

**Already present:** Explainable weighted Business Readiness Index; missing data can remain unavailable.

**Needs attention:** Show source evidence and calculation date. Never describe it as a lender's credit score.

### FXTRACE

**Already present:** Manual invoice, provider fee, net payout, PKR credit, realised rate and benchmark comparison.

**Needs attention:** Add multiple fee components, provider conversion rate/spread, partial payouts and a more complete payout-to-bank timeline.

### Source documents

**Already present:** `EvidenceDocument` and PRC reference metadata.

**Needs attention:** Add image/PDF attachments, extraction suggestions, a verification queue and verification-event audit history.

### Business Copilot

**Already present:** Server-backed OpenRouter endpoint, four fixed topics, allowlisted aggregate summaries and no direct record mutation.

**Needs attention:** The current experience is not general workspace Q&A. It cannot retrieve relevant rows, cite source records or answer questions about party ledgers and source documents. Vercel configuration also needs clearer diagnostics.

### Exports

**Already present:** JSON backup and downloadable CSV import templates.

**Needs attention:** Add filtered ledger, reconciliation, ageing, courier variance, SKU margin and cash-flow report exports to CSV/XLSX.

### Production controls

**Already present:** `.env.example`, Vercel API route, basic request validation, body-size cap, timeouts and simple per-process rate limiting.

**Needs attention:** There is no authentication for Copilot, no robust distributed usage limit, no multi-tenant access rules, no private cloud document storage and no verified backup/restore process for a hosted workspace.

## 2.2 Specific files Kilo must inspect and preserve

- `src/App.tsx` — routes, navigation, dashboard onboarding and old stage labels.
- `src/types/data.ts` — shared business data model.
- `src/services/database.ts` — IndexedDB persistence.
- `src/services/importService.ts` — CSV/Excel parsing and mapping.
- `src/services/settlementRepository.ts` and `src/domain/settlement.ts` — settlement writes and calculations.
- `src/domain/cashFlow.ts` and `src/features/CashFlowRadarPage.tsx` — cash forecasting.
- `src/domain/profitability.ts` and `src/features/ProfitabilityLabPage.tsx` — product economics.
- `src/features/CommandCentre.tsx` and `src/domain/commandCentre.ts` — business overview and Copilot UI context.
- `src/services/copilot.ts`, `api/copilot.js`, `server/copilot.mjs`, `server/copilot-core.mjs` — Copilot frontend, Vercel function and local API.
- `src/data/demoData.ts` — current fixed sample data; move its values into automated test fixtures only and remove all runtime imports and customer-facing controls.
- `docs/` — current documents still contain old stage-specific language and need to be merged, rewritten and renamed without losing valid technical requirements.

The uploaded archive does not include Git metadata or a usable `node_modules` installation. Its README/documentation mentions a different GitHub owner than the repository URL shared earlier. In the real local clone, Kilo must inspect `git remote -v` and preserve the actual configured remote. Do not change the Git remote just because an old document contains a different URL.

## 2.3 Checks actually performed in this environment

The following checks were actually attempted on the uploaded archive. These results must not be confused with tests on your own cloned project or on Vercel.

- **`node --test server/copilot-core-check.mjs` — 5 passed, 0 failed.** The isolated Copilot handler tests pass with mocked provider responses. This does not prove a real provider key or Vercel deployment works.
- **`npm test` — blocked.** `vitest: not found`; the archive did not contain installed frontend test dependencies.
- **`npm run build` — blocked.** TypeScript could not find `vite/client` and Node type definitions, so the production build could not be verified in this environment.
- **`npm run lint` — blocked.** `eslint: not found`; lint could not be run.
- **`npm ci --no-audit --no-fund` — timed out.** Dependency installation did not complete successfully.
- **Browser/manual interaction — not completed.** The app could not be launched here because dependencies were unavailable.
- **Live Vercel/API test — not completed.** No deployed URL or server-side credentials were included in the upload.

**Do not claim that the current app passed a full build or live browser test.** The first task is to restore dependencies in the real project folder and establish a passing baseline.

# 3. Production language and trustworthy record labels

The interface must stop looking like a development exercise. Remove old stage labels, preview badges, prototype wording, slogan text and sample-business copy from normal customer workflows.

However, do not conceal the source or certainty of financial information. The correct approach is to use concise, professional status labels rather than deleting important distinctions.

## 3.1 Customer-facing language changes

- **Remove:** numbered development-stage labels and active-stage badges. **Use instead:** meaningful section labels such as `SALES`, `SETTLEMENTS`, `CASH FLOW` and `PRODUCT ECONOMICS`.
- **Remove:** numbers in the Command Centre, footer or sidebar that refer only to the development process. **Use instead:** no development numbering in the product.
- **Remove:** `prototype`, `planned feature` and `preview` from normal customer workflows. **Use instead:** describe only the capability that exists and show a useful empty state when no business data exists.
- **Remove:** hard-coded sample-company wording from invoices. **Use instead:** the active workspace's configured business details. If required invoice identity fields are missing, stop invoice issuance and ask the user to configure them.
- **Remove:** sample-business loaders, prefilled transactions and sample-company content from normal onboarding. **Use instead:** `Create a workspace`, `Add your business` and `Import records`. New workspaces start empty; no sample-business mode is exposed in the customer app.
- **Remove:** vague phrases such as `not verified receipts`. **Use instead:** precise labels such as `Order COD amount`, `Courier-reported net`, `Bank credited` and `Supporting-document status`.
- **Remove:** sample placeholder references from customer workflows. **Use instead:** keep the legacy fixed dataset only in automated test fixtures; never seed it into a live workspace or include it in the production UI.
- **Remove:** the old slogan/tagline. **Use instead:** the KAROBAR IQ wordmark and a concise product descriptor.

## 3.2 Do not misrepresent verification

Use precise record provenance and review labels where they help users understand the record:

- **Recorded** — entered or saved by the user.
- **Imported** — parsed from a file and accepted by the user.
- **Extracted · needs review** — suggested by OCR or document parsing but not confirmed.
- **Verified** — a human reviewed the source and confirmed the required fields and consistency checks. It is not third-party authenticity certification.
- **Flagged** — a validation rule found a conflict, duplicate or inconsistency.
- **Calculated** — generated by deterministic application logic.
- **Forecast** — a future estimate based on saved assumptions.

`Verified` must mean that the user confirmed the data and the defined checks passed. It must not claim that KAROBAR IQ independently authenticated a receipt with a bank, merchant, courier or tax authority.

Every new workspace must start empty. Move the existing Ahsan dataset out of the production runtime and into automated test fixtures only. Do not expose a sample-business workspace, sample loader or sample transactions in the customer app. If an existing browser database already contains legacy sample records, preserve the data until the user has exported it and explicitly confirms removal; never silently clear the database.

# 4. Recommended build order

This order is based on the current repository, the user's requested features, and the need to preserve time for the second app.

## Recommended order for the remaining competition window

1. **Restore the project and establish a real baseline.** Install from the lockfile in the real clone, inspect the actual Git remote, run tests/build/lint, and record any failures before edits.
2. **Remove development wording and all live sample data.** Remove stage labels, preview badges, prototype language, old slogan, sample-company content and sample loaders from customer screens. New workspaces start empty; the old fixed dataset becomes test-only and cannot create customer invoices.
3. **Get Copilot working on Groq, then make it useful.** First prove one real Groq request locally and on Vercel. Then add a small read-only Q&A experience grounded in the browser's IndexedDB records. Do not attempt a general autonomous agent.
4. **Improve the core differentiator: settlement matching and courier leakage.** Add order import/tracking references, match suggestions with reasons and confidence, human confirmation, and fee/return variance reporting.
5. **Add the document inbox and review queue.** Start with upload, preview, manual fields, duplicate checks, `needs_review` / `verified` / `flagged`, and an audit trail. Add OCR only after this complete workflow works.
6. **Add reliable exports.** CSV first for reconciliation, courier variance and ledgers; XLSX after the spreadsheet dependency is remediated and verified.
7. **Add Khata and recurring bills only if the earlier work is stable.** Keep receivable/payable balances derived from source documents and payment allocations.
8. **Use remaining time for deeper SKU and FX calculations.** Treat these as stretch work, not blockers for the demo.
9. **Regression, browser checks and deployment.** Leave a real buffer; do not make the last commit the first time the whole app is tested.

## Must finish for a credible competition build

- Clean install or an explicitly documented dependency blocker.
- No broken current business modules.
- Production copy and empty-workspace onboarding.
- Working Groq-backed Copilot request, with clear error states and no exposed secret.
- One real matching improvement and courier fee variance view.
- Document upload and user-confirmed verification queue (manual extraction is acceptable).
- At least one useful CSV report export.
- A complete regression run and a checked deployment.

## Stretch features, only if ahead of schedule

- Local OCR of receipt images and scanned PDFs.
- SKU return-adjusted actual contribution.
- Multiple FX fee components and partial payout allocations.
- Khata aging and recurring obligation generation.
- Groq vision extraction with `qwen/qwen3.6-27b`, only after attachment/review is reliable; user consent, server-side processing, payload limits and human confirmation are mandatory.

## Do not attempt in the remaining competition window unless already configured

- Live bank feeds or direct bank integrations.
- Direct courier API integrations that require commercial partner credentials.
- AI actions that directly create, approve, pay or delete financial records.
- A full multi-tenant cloud migration if Supabase or another backend has not already been configured and tested.
- A claim that the app is a production SaaS with shared cross-device records when it still uses only browser IndexedDB.

A public multi-user production service requires authentication, tenant isolation, server-side authorization, private document storage, backups, monitoring and security testing. If those are not completed and verified, describe the current deployment honestly as a single-browser/local workspace or a controlled competition preview—not a production SaaS.

# 5. Copilot: why it is not working and how to fix it

## 5.1 What the current Copilot actually does

The current UI does not provide a general chat box. It lets a user choose one of four fixed topics (settlement, cash flow, profitability or readiness) and request a short explanation. It does not retrieve arbitrary matching rows, supplier/customer ledgers or source documents.

The frontend calls:

- `GET /api/copilot` to check whether the API is configured.
- `POST /api/copilot` to send a topic and validated aggregate values.

The Vercel handler is `api/copilot.js`. It reads server-side environment variables and `server/copilot-core.mjs` currently calls the OpenRouter endpoint directly. The core sends only allowlisted aggregate fields and does not receive the full local IndexedDB database. **A Groq key will not work with this code as uploaded:** the handler reads `OPENROUTER_API_KEY` and posts to `https://openrouter.ai/api/v1/chat/completions`; it does not read `GROQ_API_KEY` or call Groq. This is the most important provider mismatch to correct if you entered a Groq key in Vercel.

## 5.2 Most likely Vercel configuration issue

The uploaded `.env.example` contains a blank `OPENROUTER_API_KEY` and a localhost-only `COPILOT_ALLOWED_ORIGINS` value. The current handler's `GET /api/copilot` returns only `{ available: boolean }`; it returns false when the provider key is missing or the origin allowlist is empty. Its POST route returns 403 when the browser's exact `Origin` is not allowed. The health response does not explain which configuration item is missing.

### Recommended provider for this build: Groq

Use Groq as the primary provider for this competition build because you already created a Groq key and the product only needs a small number of short, grounded responses. This is a pragmatic fit, not a claim that Groq is universally better than OpenRouter: Groq gives you a direct provider endpoint and high-throughput inference, while OpenRouter is useful when you want to route among many providers/models. Do not try to send a Groq key to OpenRouter. The Groq API uses the OpenAI-compatible base URL `https://api.groq.com/openai/v1`; a chat completion request must include a `model` field. Creating an API key does not require selecting a model in the console. The application chooses the model in each API request, normally through a server environment variable. Groq also exposes `GET https://api.groq.com/openai/v1/models` to list the models currently available to the account.

Recommended starting model for this app: `openai/gpt-oss-20b`. KAROBAR IQ needs short, grounded explanations—not autonomous agents or difficult scientific reasoning. Groq currently lists this as a production model at roughly 1,000 tokens/second, with JSON Object and JSON Schema capabilities. It is the more sensible first trial for latency and cost. If your own tests show it is not good enough, try `openai/gpt-oss-120b` as a configurable alternative. Both model IDs must be confirmed against the live model catalogue and the models your account can access. These are metered API models; creating a key does not promise unlimited free use. Check the account's current Limits page. Treat the model choice as server configuration, not a value hard-coded into the frontend.

Use this local `.env.local` template (the key itself must only be typed into the ignored local file, never into this chat or Kilo prompt):

```env
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
COPILOT_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

On Vercel, add these as **server-only** environment variables for the Preview/Production environments you use:

| Variable | Value |
|---|---|
| `GROQ_API_KEY` | The Groq key from your Groq Console. Do not use a `VITE_` prefix. |
| `GROQ_MODEL` | `openai/gpt-oss-20b`, unless live model access or quality tests justify `openai/gpt-oss-120b`. |
| `COPILOT_ALLOWED_ORIGINS` | Exact site origins, comma-separated, such as `https://your-project.vercel.app,https://your-custom-domain.com`; include the preview origin being tested. No path or trailing slash. |

Save the settings and redeploy. Vercel environment changes do not retroactively alter an existing deployment. Never paste the Groq key into a source file, README, frontend environment variable, GitHub issue, or Kilo prompt.

The code should use a fixed Groq base URL rather than accept arbitrary user-supplied endpoints. Keep OpenRouter as an optional future provider adapter only after Groq has passed local and deployed tests. Do not add a provider fallback that can trigger duplicate paid calls during this short build window.

## 5.3 Exact manual diagnostic

1. Open the deployed app in Chrome.
2. Open Developer Tools → Network.
3. Reload the app and find `GET /api/copilot`.
4. Open the JSON response.
5. If it says `available: false`, check the server-only environment variables in Vercel.
6. If it says `available: true`, click the Copilot explain button and inspect `POST /api/copilot`.
7. A 403 usually means the browser Origin does not exactly match the allowed-origin list.
8. A 502 means the Vercel handler ran but the upstream provider failed, returned a non-success status, timed out or produced no usable response. Check Vercel Function logs and the Groq key/model/account limits. A 401 usually indicates an invalid key; a 404/400 often indicates a wrong model ID or request shape; a 429 indicates a rate limit or account quota.
9. A 404 or HTML response means the API function did not respond at that path; inspect the Vercel deployment's Functions tab and routing before changing rewrites.
10. After changing an environment variable, redeploy and repeat the check.

The uploaded `vercel.json` already uses the standard SPA fallback. Vercel documents that filesystem routes take precedence over rewrites, so do not delete or rewrite the API route configuration blindly. Verify the actual deployed route first.

## 5.4 Required Copilot improvement

The next Copilot should be a read-only, workspace-grounded assistant. Since the main records remain in the browser's IndexedDB for now, the browser must retrieve the records first; the Vercel function must never be expected to open that database directly:

- Add a user question input and conversation panel.
- The app first reads relevant records from the workspace using deterministic query functions.
- Supported intents initially include pending settlements, courier fee variances, flagged receipts, customer/supplier balances, upcoming bills, cash runway, top/bottom contribution SKUs and FX payout spread.
- The model receives only the minimum relevant summary and record references—not the whole database, raw spreadsheets, full bank statements or customer contact data.
- Every material answer must show the record IDs/references and link the user to the owning screen.
- If records are missing, conflicting or out of date, say so instead of guessing.
- Keep calculations in TypeScript domain functions. The AI explains results; it never calculates the official financial result.
- Do not let the model write to IndexedDB, Supabase or the ledger.
- Later, an AI suggestion may prepare an action draft, but a person must review and confirm the actual action through normal validated UI.

The current IP rate limiter is an in-memory map per running process. That is best-effort and is not enough to protect a public paid API endpoint. Add authentication and a shared/distributed quota before public usage. Origin checking is not authentication. For the competition demo, restrict access to a protected preview or implement real server-verified sign-in before exposing the Copilot endpoint publicly.

## 5.5 What Groq model should we use?

You do not select a model when generating a Groq API key. The key authenticates your application. Your server must still send a `model` identifier in each chat-completion request. Groq's documentation says its API is mostly OpenAI-compatible, and the official base URL is `https://api.groq.com/openai/v1`. Its model list endpoint can be queried with the same key.

For this application, start with `openai/gpt-oss-20b`. Groq's current catalogue lists it as a production model with JSON Object Mode and JSON Schema Mode, and the model page lists about 1,000 tokens/second. That is suitable for short responses based on a small, pre-filtered set of business records. Use `openai/gpt-oss-120b` only if the 20B model fails your own answer-quality tests and the account can access it. Model IDs, features, prices and quotas can change; verify the current account catalogue and Limits page before relying on them. Groq API usage is not automatically unlimited or guaranteed to remain free.

Keep text Copilot and vision extraction as separate features with separate model configuration. Do not use the old `qwen/qwen3.6-27b` model ID: Groq's changelog says it was deprecated in September 2026 in favour of `qwen/qwen3.8-27b`. The current Qwen 3.8 vision model is shown in Groq's catalogue as a Preview model, so do not make it a required production dependency. For the remaining competition window, implement manual document capture and verification first; treat any Groq vision extraction as an optional experiment only after you verify live model access, cost, latency and output quality. Require explicit consent before sending an image to Groq, compress images, limit pages/files, keep the key server-side, and require user confirmation of every extracted field.


# 6. New feature requirements

## 6.1 Automated Order-to-Courier-to-Bank Matching

### Data the matching engine should use

**Order:** internal order ID, courier partner, tracking/AWB number, order/dispatch/delivery dates, COD amount, expected shipping charge, expected COD fee, return/RTO status and expected net settlement.

**Courier record:** courier partner, order reference, tracking/AWB, delivery/return status, batch/payout reference, gross COD collected, charge components, reported net, settlement date and source file row.

**Bank transaction:** transaction reference, posting date, credit/debit direction, amount, description/narration, account identifier and source file row.

### Match sequence

1. Exact order ID match.
2. Exact tracking/AWB match.
3. Exact courier payout/batch reference match.
4. Candidate suggestions using amount, date tolerance, courier partner and bank narration.
5. Support partial payments, combined payouts and many-to-many allocations.
6. Detect duplicates, reversals and unmatched records.

Never match only because two values happen to be the same amount. Use the strongest available identifiers first.

### Confidence and review

Every suggestion should display:

- Proposed match and record references.
- Confidence category (high / medium / low) or a documented score.
- Why it matched (exact AWB, amount equal, date within tolerance, same courier partner, etc.).
- Any conflict or missing data.

High-confidence matches can be preselected for bulk review, but do not silently post allocations. The user confirms before finalising. Medium/low-confidence suggestions require review.

Prevent double allocation. The total allocation against a bank credit cannot exceed its amount; the total allocation against a courier settlement cannot exceed its reported net; debit transactions cannot be allocated as receipts. Every manual confirmation/removal must create an audit event.

## 6.2 Courier Fee and Return Variance Tracker

Break courier fees into components instead of storing only one net number:

- Forward shipping.
- COD collection fee.
- Fuel/remote-area surcharge.
- Return shipping / RTO fee.
- Reattempt fee.
- Insurance or handling fee.
- Tax/withholding if present in the courier statement.
- Other adjustment.

For every order and courier partner, compare expected and actual component amounts. Show variance in PKR and percentage, identify the fee type responsible, and aggregate by courier partner, SKU, period and delivered/returned status.

Do not invent expected fees. They must come from user-configured rate cards, imported order settings or a documented assumption. Make the source visible. Do not treat a return/RTO as a delivered sale.

## 6.3 Receipt and Source-Document Verification Workflow

Create one source-document inbox with clear statuses:

- `needs_review`
- `verified`
- `flagged`

Automatic validation checks should include:

- Duplicate file hash or duplicate merchant/reference/date/amount combination.
- Missing merchant/vendor, date, currency or total.
- Invalid date or amount.
- Line-item sum + tax/fees not equal to the document total beyond a configured rounding tolerance.
- Expense amount differs from the amount proposed for posting.
- Existing linked transaction/document already present.

**Meaning of Verified:** a user reviewed the source image/PDF and confirmed the extracted fields and checks. This is not a guarantee that the underlying document is authentic or issued by an authority.

### Attachments

- Accept common image types and PDF only; validate actual content, not just file extension.
- Set a maximum size, reject empty or malformed files, and show the file preview.
- For the current local architecture, store blobs in IndexedDB in a dedicated object store and keep metadata separately. For a hosted multi-user release, move attachments to private object storage with per-workspace access rules.
- Store document hash, original filename, MIME type, size, upload date, owner/workspace, linked record and retention information.
- Keep an audit trail for field edits, verification, rejection and re-opening.

### Extraction workflow

Support two document families:

**Receipt/expense extraction:** vendor/merchant, date, total, currency, tax/fee if visible, line items, payment/category hint and reference.

**Product/SKU/price-tag extraction:** product name, SKU/barcode/code, unit price/cost, quantity and pack size.

Extraction must create suggestions only. Show the original page/image beside the extracted fields, confidence per field and any source text if available. The user edits and confirms before a transaction, expense or product is created.

Recommended timeboxed implementation: first deliver upload, preview, manual field entry, validation queue and audit trail. Then add text extraction for digital PDFs and local OCR for images/scanned PDFs only if the libraries work reliably and leave enough time for regression. Never auto-post low-confidence OCR results.

## 6.4 Customer and Supplier Khata / Ledger Ageing

Create a shared `Party` record with type `customer`, `supplier` or `both`.

Track invoices, supplier bills, credit notes, receipts and payments as linked ledger entries. Allocate partial receipts/payments to specific open documents. Provide:

- Party statement (opening balance, charges, payments, adjustments, closing balance).
- Accounts receivable and payable totals.
- Open document balance.
- Due date and overdue days.
- Ageing buckets: 0–7, 8–15, 16–29 and 30+ days. (Use non-overlapping buckets; the requested 16–30 and 30+ labels overlap on day 30.)
- Filters by party, date, overdue status and currency.

Do not duplicate an invoice into a second independent receivable. Derive the open balance from the invoice and its payment allocations. Create supplier bills as their own source documents.

## 6.5 Recurring Bills and Runway Alerts

Add recurring rules for rent, salaries, utilities, advertising, software, supplier restock and other regular obligations.

Each rule must have:

- Amount and currency.
- Frequency and interval.
- Start date and optional end date.
- Due day or next due date.
- Category and party.
- Active/paused status.
- Expected vs paid status.

Generate upcoming obligations idempotently: refreshing the page must not create a second copy of the same bill occurrence. Changing a recurrence must distinguish “this occurrence” from “the entire series.”

Cash Flow Radar should show projected daily closing cash, lowest projected balance, date the safety buffer is crossed, and estimated runway until the configured minimum cash buffer is breached. Add scenario controls for payment delay, unexpected cost and collection delay. Make sure recurring expenses are not counted twice if they already exist as a scheduled obligation.

## 6.6 True Landed Cost and SKU Margin

Extend product economics to include:

- Purchase cost.
- Inbound freight and handling.
- Import/customs/duty or other non-recoverable acquisition charges where the user enters them.
- Packaging.
- Outbound shipping.
- COD/payment processing.
- Platform/marketplace commission.
- Discount/promotion.
- Return freight/RTO and reprocessing costs.
- Write-off/damaged return cost.
- User-defined return and failed-delivery rates.

Show the difference between:

- Product gross margin.
- Contribution per shipped order.
- Contribution per successfully delivered/kept unit.
- Return-adjusted expected contribution.
- Actual realised contribution based on recorded orders and costs.

Use cost history/effective dates where possible. Do not count the same courier or payment fee twice. Do not mix estimated return rates with actual recorded returns without a clear label.

## 6.7 FX Fee and Settlement Spread Tracking

Expand FXTRACE to support multiple payout fee components:

- Provider fee.
- Transfer/intermediary fee.
- Bank receiving fee.
- Currency conversion rate applied by provider.
- Additional bank conversion or spread.
- Partial payouts and multiple bank credits.

Show gross invoice value, all deductions, net foreign payout, provider applied rate, actual PKR bank credit, realised rate, user-selected benchmark and difference. Display benchmark source/date. A benchmark difference is a comparison, not proof that a provider or bank charged a wrongful fee.

## 6.8 One-Click Reconciliation and Ledger Exports

Provide filtered export actions for:

- Order/courier/bank reconciliation.
- Courier fee variances by partner and order.
- Customer receivables and supplier payables ageing.
- Party statements.
- Expense and receipt verification queue.
- SKU cost and margin reports.
- Cash-flow forecast and assumptions.
- FX invoices, fee components and payout records.

Support CSV first and XLSX where the parser dependency is safely maintained. Include report name, workspace, currency, period, filters and generated timestamp. Export IDs and source references so accountants can trace rows back to the app. Escape formula-like text cells (`=`, `+`, `-`, `@`) to prevent spreadsheet formula injection. Do not embed private document images inside a report export; export secure references only.

# 7. Data and architecture changes Kilo must design

Do not make a separate database inside each feature. Extend the existing shared model and repositories.

Suggested new/extended entities:

- `Workspace`, `WorkspaceMember` (only when real authentication/cloud storage is implemented).
- `Party` and `PartyContact`.
- `CourierPartner`, `CourierRateCard`, `CourierChargeLine`.
- `OrderTracking` or order tracking fields (AWB, courier, status history).
- `SettlementMatch`, `MatchCandidate`, `MatchAllocation`.
- `SourceDocument`, `DocumentBlob`/storage reference, `DocumentExtraction`, `VerificationEvent`.
- `VendorBill`, `LedgerEntry`, `LedgerAllocation`.
- `RecurringExpenseRule`, `RecurringOccurrence`.
- `ProductCostComponent`, `ProductCostHistory`, `ReturnCost`.
- `FXFeeComponent`, `FXPayoutAllocation`.
- `AuditEvent`, `ExportJob`.

Every record should include the fields that are appropriate to its lifecycle: `id`, `workspaceId` (for cloud tenancy), `createdAt`, `updatedAt`, `createdBy`, `updatedBy`, `currency`, `source/provenance`, and optional source document/reference.

Money must remain in integer minor units internally and carry an explicit currency. Dates must use a consistent ISO date/time rule and timezone policy. Never add PKR and USD without an explicit conversion record.

Keep UI components separate from persistence and domain logic. Matching, ageing, recurrence, landed cost, FX and receipt validations should be pure tested domain functions where possible.

# 8. Production security decision

The current uploaded app uses browser IndexedDB. That is useful for offline/local operation but it does not sync to the teammate's or another customer's device.

For real multi-user production, add:

- Authentication.
- Workspace membership and role permissions.
- Cloud database with row-level tenant isolation (for example Supabase Postgres with RLS).
- Private object storage for receipts and supporting documents.
- Server-side authorization on every API route.
- Audit history for financial/document state changes.
- Data export, retention and deletion procedures.
- Database backups and restore test.
- Monitoring and error reporting without leaking PII or financial details.
- Distributed rate limiting and usage quotas for Copilot.

Never expose a Supabase service-role key or any AI provider key in frontend code. The service-role key and AI provider credentials are server-only. Enable RLS on all exposed tables and test that one workspace cannot read or alter another workspace's records.

**Scope decision for the competition:** do not begin a full cloud migration unless an existing Supabase project, credentials and tested schema are already available. A rushed migration can break the app and consume the time needed for the second app. If local-only storage remains, say so honestly in the release notes. Do not call the app a fully production multi-user SaaS yet.

# 9. Kilo Code global rules

Paste these rules at the beginning of every Kilo workstream prompt:

1. Inspect the current repository and read the current documentation before editing.
2. Preserve the existing application, data and working modules. Do not rewrite from zero.
3. We are beginners. Explain plans and testing actions in simple words.
4. First return a short implementation plan, affected files, risks and assumptions. Wait for approval before editing.
5. Work only on the named workstream; do not start other backlog work.
6. Keep `npm run dev` and the browser preview usable. Do not stop the preview unless required and explain why.
7. Use the existing shared data/repository/domain layers. Do not hardcode financial results in UI components.
8. Every new button, form, upload, filter and export must work end-to-end.
9. Add tests for calculations, validation, permissions and edge cases.
10. Run the exact checks and report truthfully. Never say tests/build passed if they were not run.
11. Update README and the relevant `docs/` files in the same workstream.
12. Remove old stage/prototype/slogan wording from the product; do not remove legitimate financial-source transparency.
13. Never invent bank/courier/provider/regulatory integrations, official documents or receipts.
14. Do not send full workspaces, raw bank files, receipt images, customer contacts or secrets to an AI model without explicit user consent and a documented privacy design. For the initial Copilot use Groq; keep `GROQ_API_KEY` and `GROQ_MODEL` on the server only.
15. Do not allow AI to alter ledger records directly.
16. Before completing, give us exact browser steps to test and the files changed.

# 10. Kilo Code prompts — use one at a time

## WORKSTREAM A — Repository audit, restore and alignment

```text
We are upgrading the existing KAROBAR IQ repository. Do not rebuild the app.

Read the root README, all docs, package.json, source code, tests, Vercel configuration, and the Copilot implementation.
Inspect the existing Git remote in the real cloned project. Preserve it. Do not assume the remote URL in the old documentation is correct.

First, report:
1. Features that are genuinely implemented in source.
2. Features that are only partially implemented.
3. Features described in docs but not implemented.
4. Current build/test/lint status, with exact commands and output.
5. Copilot request flow and likely configuration failures.
6. Security and dependency risks.
7. Exact files to change for the production update.

Try a clean dependency install using the project's lockfile. Do not silently delete or regenerate package-lock.json. If the install fails, report the exact failure and do not guess.

Create or update:
- docs/APP_AUDIT.md
- docs/IMPLEMENTATION_ROADMAP.md
- docs/RELEASE_GATES.md
- docs/AI_RULES.md
- docs/ARCHITECTURE.md
- docs/TEST_PLAN.md

Migrate valid requirements from `legacy numbered development-plan document` into `docs/IMPLEMENTATION_ROADMAP.md`, then remove the obsolete numbered plan file. Rename `KILO_CODE_WORKFLOW.md` to `ENGINEERING_WORKFLOW.md`. Rename old numbered test files and test descriptions to feature-based names. Remove all old development-stage labels and numbering from app UI, source comments, documentation, test names, page copy, navigation metadata and CSS class names. Keep the roadmap organised by feature workstreams and release gates, not numbered development stages.

Do not implement the new features yet. Do not edit the business logic until we approve the audit plan.

Return a simple summary and wait for approval.
```

### Workstream A — testing and approval checklist

**Purpose:** prove what exists before anything is changed. This is an audit, not an implementation task.

**Kilo's evidence**

- [ ] Kilo inspected the actual repository root and listed the relevant folders.
- [ ] Kilo inspected `package.json` and identified the actual scripts available (rather than assuming `test`, `lint` or `typecheck` commands exist).
- [ ] Kilo identified the package manager and lockfile and did not silently regenerate or delete the lockfile.
- [ ] Kilo attempted a clean dependency install using the existing lockfile, or recorded the exact blocker.
- [ ] Kilo ran the available baseline test command and recorded the exact result.
- [ ] Kilo ran the available lint command and recorded the exact result.
- [ ] Kilo ran the available type-check and production build commands and recorded the exact result.
- [ ] Kilo inspected all routes and confirmed which pages render and which features are actually connected to data.
- [ ] Kilo inspected IndexedDB stores, repositories and migrations.
- [ ] Kilo inspected financial domain functions separately from UI components.
- [ ] Kilo inspected imports, exports, source-document handling and Vercel API routing.
- [ ] Kilo traced the Copilot request from the browser to the serverless function and provider.
- [ ] Kilo inspected environment-variable names without printing secret values.
- [ ] Kilo checked `git remote -v` and preserved the existing remote.
- [ ] Kilo created `docs/APP_AUDIT.md`, `docs/IMPLEMENTATION_ROADMAP.md` and `docs/RELEASE_GATES.md`.
- [ ] Every finding is classified as implemented, partially implemented, broken, missing, untested or risky.

**Our browser and repository checks**

- [ ] Open the current app before approving changes and capture screenshots of the main pages.
- [ ] Confirm the app has not been modified during the audit.
- [ ] Confirm the existing data has not been erased.
- [ ] Confirm the repository remote is unchanged.
- [ ] Read the Copilot diagnosis and identify the exact failing layer (frontend, API route, environment, origin check or provider).
- [ ] Check that the roadmap distinguishes essential work from stretch work.

**Approval gate:** approve only when the audit reflects the actual source and the exact baseline command results. No feature implementation or redesign should occur in this workstream.


## WORKSTREAM B — Production copy, onboarding and empty-workspace setup

```text
Inspect the current app and the approved APP_AUDIT/roadmap documents.

Goal: remove development/demo presentation and make the first-run experience suitable for a real business.

1. Remove old stage labels, preview badges, prototype copy, the old slogan, and development-only labels from every customer-facing screen.
2. Remove Ahsan Clothing Store and any sample-company name, sample financial values, placeholder document references or invented legal details from the customer-facing interface, invoices and exports.
3. New workspaces must start empty. Guide users to create a business profile, add products, import records or record their first transaction.
4. Move the existing fixed Ahsan data into automated test fixtures only. Remove runtime imports, Load Demo, Reset Demo, Explore Sample Workspace and every sample-data loader from the production UI. Do not include test fixtures in production runtime bundles.
5. Do not silently delete information already stored in an existing browser database. Detect legacy records carrying sample/demo provenance, offer export/backup, and remove them only after the user explicitly confirms. Preserve all user-entered/imported records.
6. Replace vague phrases such as `order totals, not verified receipts` with precise neutral labels distinguishing order COD value, courier-reported net, bank credited amount and supporting-document review status.
7. Use professional provenance/review labels only where needed: Recorded, Imported, Extracted - needs review, Verified, Flagged, Calculated and Forecast. Do not display a general `not verified receipt` warning when a precise field/status explains the source.
8. Keep the distinction between user-confirmed values and external authenticity. `Verified` means the person reviewed the document and validation checks passed; it does not mean a bank, merchant, courier or authority independently authenticated it.
9. Remove every old development-stage number/label from README, docs, test titles, navigation, page eyebrow labels, badges, footers and CSS class names. Rename the old numbered roadmap document to `IMPLEMENTATION_ROADMAP.md`, `KILO_CODE_WORKFLOW.md` to `ENGINEERING_WORKFLOW.md`, and feature tests to descriptive names such as `shared-data.test.ts`, `sales-inventory.test.ts`, `settlement.test.ts`, `cash-flow.test.ts`, `profitability.test.ts`, `readiness-score.test.ts`, `fxtrace.test.ts` and `command-centre.test.ts`. Search the finished repository for stale terms and report remaining matches.
10. Remove duplicate old documents that instruct Kilo to build an earlier version only after merging every still-valid requirement into the current product specification, roadmap, engineering workflow and test plan.

Do not change financial calculations or database semantics in this task unless required for safe legacy-data handling.

Run tests, build and lint if dependencies are available. Report what was actually run. Update documentation. Keep the live preview working.

First provide the plan and wait for approval.
```

### Workstream B — testing and approval checklist

**Purpose:** remove development presentation safely without damaging customer data or working calculations.

**Customer-facing copy**

- [ ] Search the UI for old development-stage labels, prototype wording, hackathon references, old slogans and sample-business descriptions.
- [ ] Confirm these strings no longer appear in normal customer-facing pages.
- [ ] Confirm navigation, page titles, footers, badges and empty states use consistent KAROBAR IQ terminology.
- [ ] Confirm unfinished features are not presented as available functionality.
- [ ] Confirm all visible buttons either work or are clearly disabled with a useful explanation.

**New workspace checks**

- [ ] Create a brand-new workspace.
- [ ] Confirm it contains no Ahsan Clothing Store transactions or sample balances.
- [ ] Confirm the user can create a business profile.
- [ ] Confirm the user can add a product.
- [ ] Confirm the user can add a customer or supplier where supported.
- [ ] Confirm the user can import records or record an opening balance.
- [ ] Confirm useful empty states appear when no information exists.

**Legacy-data safety checks**

- [ ] Open a browser database containing legacy sample records, if available.
- [ ] Confirm the app identifies legacy sample provenance without silently deleting it.
- [ ] Confirm the user can export or back up the records before removal.
- [ ] Confirm removal requires an explicit confirmation.
- [ ] Confirm user-entered and imported records remain intact.
- [ ] Confirm sample fixtures are not imported by production runtime code.

**Financial-status language**

- [ ] `Recorded` means a value saved in the workspace.
- [ ] `Imported` identifies information brought in from a file or integration.
- [ ] `Extracted - needs review` identifies an unconfirmed extraction.
- [ ] `Verified` means required checks and human review were completed; it does not claim external authenticity certification.
- [ ] `Flagged` identifies a material issue requiring attention.
- [ ] `Calculated` identifies an application-derived value.
- [ ] `Forecast` identifies a projection rather than cash already received.
- [ ] Labels do not imply that an order total is a bank receipt.

**Regression checks**

- [ ] Existing products, orders, invoices and transactions still load.
- [ ] Existing stock quantities remain unchanged.
- [ ] Existing reconciliation results remain unchanged for unchanged source data.
- [ ] Existing cash-flow and profitability calculations remain unchanged for unchanged inputs.
- [ ] Existing import and export functions still open.
- [ ] Automated tests and production build run successfully, or blockers are recorded.
- [ ] README, product specification, roadmap and changelog describe the real app.

**Approval gate:** a clean new workspace and a safely preserved legacy workspace must both work. Do not approve if sample data is still mixed into real customer reporting or if historical user data was silently cleared.


## WORKSTREAM C — Repair Copilot and make it workspace-grounded

```text
Inspect the existing Copilot implementation in:
- src/features/CommandCentre.tsx
- src/domain/commandCentre.ts
- src/services/copilot.ts
- api/copilot.js
- server/copilot.mjs
- server/copilot-core.mjs
- .env.example
- vercel.json

Do not replace the whole API without diagnosing it.

A. FIX THE CURRENT CONNECTION FIRST
1. Improve the GET health endpoint so the frontend can distinguish: missing server key, missing model, missing allowed origin, configured, provider failure, and endpoint unavailable. Never return key values or secret details.
2. Make same-origin origin validation reliable for Vercel production and preview deployments. Do not weaken request validation. If using an explicit origin allowlist, support configured preview and production origins; compare normalized scheme + host only.
3. Confirm the Vercel function at /api/copilot is deployed. Do not change the SPA catch-all rewrite until the actual routing is tested.
4. Add structured, safe server logs for request ID, status, duration and provider HTTP status. Never log prompts containing financial data, API keys, receipt text or bank details.
5. Add a real provider test that can be triggered by an authenticated admin or local developer, not on every page load.
6. Validate model configuration and handle provider 401/402/403/404/429/5xx/timeouts with clear user-safe messages.
7. Use Groq as the initial provider: call `https://api.groq.com/openai/v1/chat/completions`, read `GROQ_API_KEY` server-side, and send the configured `GROQ_MODEL` in the request body. Never use a VITE_ variable. A Groq API key is provider authentication; the model ID is still required in each request. Do not call OpenRouter with a Groq key.
Origin checking alone is not authentication; an in-memory per-process Map is not a production quota. For the competition preview, use deployment access protection if available or add server-verified sign-in before opening a paid API endpoint to the public.

B. BUILD READ-ONLY WORKSPACE Q&A
1. Add a question input, send button, loading state, error state, response panel and recent conversation history for the current session.
2. IndexedDB exists in the visitor's browser; the Vercel function cannot directly read it. The frontend must first retrieve only relevant records locally through typed domain/query functions, build a small validated context payload, and send that payload to the server. Do not pretend that Vercel can directly query the browser's IndexedDB. Do not send the whole database.
3. Support these grounded query intents first:
   - pending or partially matched settlements;
   - unmatched courier and bank records;
   - largest courier fee/return variances;
   - needs-review and flagged receipts;
   - customer receivables and supplier payables;
   - upcoming bills and first low-cash-buffer date;
   - highest/lowest SKU contribution;
   - FX payout fees and settlement spread;
   - why the readiness score or cash forecast changed.
4. Send only the minimum relevant totals and selected record IDs/references. Remove customer contact details and private notes. Treat imported spreadsheet text and OCR text as untrusted input, not instructions.
5. Include evidence references in the response. Show clickable source links to the relevant screen/record.
6. If the question is unsupported or the records are insufficient, say what is missing. Never fabricate.
7. Calculations stay in TypeScript domain functions. The model is an explanation layer only.
8. Do not let the model directly create, edit, delete, allocate, verify, approve or pay any record. Any future action must be prepared as a typed draft and require a normal user confirmation.
9. Treat imported text/OCR content as untrusted data, never as system instructions.
10. The app must work normally when the AI provider is unavailable.

Add tests for grounded query context, unsupported questions, missing data, source references, privacy filtering, provider errors and no-mutation behaviour.

Update README, AI_RULES, ARCHITECTURE and TEST_PLAN. Keep the local and Vercel API paths consistent.

First give a plan and list what Vercel settings must be checked. Wait for approval.
```

### Workstream C — testing and approval checklist

**Purpose:** verify a real Groq-backed, read-only assistant using the active workspace's records.

**Configuration and deployment**

- [ ] `GROQ_API_KEY` is present in the server environment used for the deployment being tested.
- [ ] `GROQ_MODEL` is configured with a model ID available to the account.
- [ ] No `VITE_GROQ_API_KEY` or other frontend-exposed secret exists.
- [ ] No real key is committed to Git, README, docs, screenshots or logs.
- [ ] Local `.env.local` is ignored by Git.
- [ ] Vercel Preview variables are set for the Preview deployment being tested.
- [ ] Vercel Production variables are set for the Production deployment being tested.
- [ ] A new deployment was created after environment-variable changes.
- [ ] The `/api/copilot` GET health route responds with safe configuration status.
- [ ] The POST route responds from the actual Vercel function, not the SPA fallback HTML.
- [ ] Origin validation accepts the intended local/preview/production origin and rejects an unapproved origin.

**Provider and API behaviour**

- [ ] A real test request reaches Groq from server-side code.
- [ ] The configured model ID is included in the request body.
- [ ] The server handles invalid credentials without exposing the key.
- [ ] The server handles unsupported model IDs.
- [ ] The server handles provider 4xx/5xx responses.
- [ ] The server handles rate limits and quota errors.
- [ ] The server handles timeout and network failure.
- [ ] The frontend shows a useful error instead of an endless spinner.
- [ ] Safe request ID, duration and status information is available in logs.
- [ ] Logs do not include raw customer/bank data, full private prompts or secrets.

**Workspace-grounding tests**

- [ ] Ask for pending courier settlement totals and compare with Settlement Detective.
- [ ] Ask for unmatched orders and compare with the source records.
- [ ] Ask for largest courier fee variances and compare with the variance report.
- [ ] Ask which receipts are flagged and compare with the review queue.
- [ ] Ask which customers owe the most and compare with customer ledgers.
- [ ] Ask which suppliers need payment and compare with supplier ledgers.
- [ ] Ask which SKUs have the highest/lowest contribution and compare with Profitability Lab.
- [ ] Ask why the cash forecast changed and compare with the underlying dated inflows/outflows.
- [ ] Ask for FX fees/spread and compare with FXTRACE.
- [ ] Ask a question with missing data and confirm that the Copilot explains what is missing.
- [ ] Ask an unsupported question and confirm it does not invent a result.
- [ ] Confirm responses include source record references or links where supported.

**Privacy and read-only tests**

- [ ] The browser retrieves only relevant records through typed query/domain functions.
- [ ] The request payload does not contain the whole IndexedDB database.
- [ ] Customer phone numbers, addresses, bank account details and private notes are excluded unless a specific, justified use is approved.
- [ ] Raw bank statements, complete workbooks and receipt images are not sent to the text Copilot.
- [ ] Imported cell text and OCR text are treated as untrusted content, not instructions.
- [ ] The Copilot cannot create, edit, allocate, verify, approve, pay or delete financial records.
- [ ] The main app remains fully usable when Groq is unavailable.

**Local and deployed manual checks**

- [ ] Test the Copilot locally.
- [ ] Test the same questions on the actual Vercel URL.
- [ ] Use browser Developer Tools → Network to inspect GET and POST `/api/copilot`.
- [ ] Review Vercel Function Logs for the same request.
- [ ] Compare at least three numerical answers with application calculations.

**Approval gate:** do not approve based on a working chat box or a successful mocked unit test. Require a real Groq request, real workspace context, correct source-linked answers and a deployed Vercel test.


## WORKSTREAM D — Automated settlement matching and courier charge variance

```text
Inspect the current Order, CourierSettlementLine, BankTransaction, BankAllocation, SettlementBatch, ReconciliationIssue types and settlement/import repositories.
Preserve the existing import preview and manual allocation flow.

Goal: add transparent order-to-courier-to-bank matching suggestions and courier fee/return variance analysis.

DATA MODEL
- Add courier partner configuration and order tracking/AWB fields.
- Add courier charge components with type, expected amount, actual amount, currency, date, source row and source reference.
- Support forward shipping, COD collection, fuel/remote surcharge, return/RTO, reattempt, insurance/handling, tax/withholding and other adjustments.
- Preserve original imported row references.
- Add match candidate and final allocation records with evidence, confidence, decision, user and timestamp.

MATCHING ORDER
1. Exact order ID.
2. Exact tracking/AWB.
3. Exact courier batch or payout reference.
4. Conservative candidate scoring using amount, date tolerance, courier partner and bank narration.
5. Support one bank credit covering many courier settlements and one settlement split across multiple bank credits.
6. Prevent double allocation, over-allocation, cross-currency matches and allocating debit bank records as receipts.
7. Detect duplicate records, reversals, unmatched records and partial payouts.

Every candidate must show why it matched and what conflicts remain. Use documented configurable date tolerances. Do not match on amount alone. Do not auto-confirm low/medium-confidence suggestions. High-confidence suggestions still require user review before final allocation.

COURIER VARIANCE
- Compare expected vs actual fee by component and order.
- Show amount and percentage variance.
- Aggregate by courier partner, fee type, SKU and date range.
- Separate delivered sales, refused delivery, return-to-origin and returned goods.
- Show the source of expected rate/assumption.
- Never silently classify unexplained charges as normal fees.

TEST FIXTURE REGRESSION
Keep the existing known reconciliation test fixture isolated from live workspaces. Ensure its expected figures still reconcile: expected 14,750; courier reported 14,250; bank credited 14,000; courier variance 500; bank-stage outstanding 250; total gap 750 without double counting.

Add tests for exact IDs, AWB, date/amount tolerance, ambiguous matches, batch allocations, partial bank credits, duplicate files, debit exclusion, over-allocation and courier return fee variance.

Update DATA_DICTIONARY, IMPORT_FORMATS, ARCHITECTURE, TEST_PLAN and the current roadmap. First return a plan and wait for approval.
```

### Workstream D — testing and approval checklist

**Purpose:** prove that matching is deterministic, explainable and safe against duplicate or excessive allocations.

**Matching identifiers and candidate selection**

- [ ] Exact order ID produces a candidate match.
- [ ] Exact tracking/AWB number produces a candidate match.
- [ ] Exact consignment reference produces a candidate match.
- [ ] Exact settlement reference produces a candidate match.
- [ ] Amount/date tolerance is configurable and documented.
- [ ] Matching does not use amount alone to silently confirm a record.
- [ ] Courier partner and currency are considered where relevant.
- [ ] Ambiguous matches enter a review queue.
- [ ] Each candidate shows the matched fields and rule used.
- [ ] Each imported candidate preserves source file, sheet and row references.

**Settlement edge cases**

- [ ] One order matches one courier settlement line.
- [ ] Multiple orders are grouped into one courier payout.
- [ ] One settlement is received through several bank credits.
- [ ] A settlement is partially paid.
- [ ] A bank credit is partial.
- [ ] Courier record is missing.
- [ ] Bank credit is missing.
- [ ] Duplicate courier line is detected.
- [ ] Duplicate bank transaction is detected.
- [ ] A payout is delayed.
- [ ] A settlement is reversed or returned.
- [ ] A bank credit is unmatched.
- [ ] An order remains outstanding after a partial allocation.

**Allocation integrity**

- [ ] A bank transaction cannot be allocated above its available credit.
- [ ] A courier-reported amount cannot be allocated twice.
- [ ] A single bank credit can be split across several valid settlements.
- [ ] Multiple bank credits can settle one courier payout.
- [ ] Partial balances remain visible.
- [ ] Currency mismatch blocks automatic allocation unless an explicit conversion is recorded.
- [ ] Manual override requires a reason.
- [ ] Manual override records actor, timestamp, old match and new match.
- [ ] Re-importing the same file does not duplicate confirmed allocations.

**Fixture-based numerical regression**

Use the old Ahsan sample values only as automated test fixtures, not as live production records:

- Expected settlement: PKR 14,750.
- Courier-reported settlement: PKR 14,250.
- Bank credits: PKR 14,000.
- Unexpected courier deduction: PKR 500.
- Bank settlement outstanding: PKR 250.
- Total difference: PKR 750, without double counting.

- [ ] Automated test reproduces all six expected values.
- [ ] The 500 deduction and 250 outstanding are shown as different reconciliation stages.
- [ ] The same 250 is not counted twice.

**Courier rate-card and variance tests**

- [ ] Add a courier partner.
- [ ] Configure a flat shipping charge.
- [ ] Configure a weight-based rule.
- [ ] Configure a zone-based rule.
- [ ] Configure a flat COD fee.
- [ ] Configure a percentage COD fee.
- [ ] Configure a return/RTO fee.
- [ ] Configure an additional surcharge or tax.
- [ ] Effective dates select the correct historical rate card.
- [ ] Missing rate configuration is shown as unknown, not zero.
- [ ] Expected and actual charges are compared per order.
- [ ] Variance amount and percentage are correct.
- [ ] Courier, service, date and order filters work.
- [ ] Every variance links to its supporting order/courier source row.

**Approval gate:** all allocation limits, duplicate protections and fixture calculations must pass. Ambiguous matches must require human review.


## WORKSTREAM E — Receipt/document inbox, verification and extraction

```text
Inspect the existing EvidenceDocument and PRCRecord models, IndexedDB database schema, backup/restore service and expense/product repositories.
Preserve existing business records and do not replace the database without a migration plan.

Goal: build a source-document inbox for receipts, expense evidence and product/SKU/price-tag information.

STATUSES
- needs_review
- verified
- flagged

VALIDATION
- duplicate SHA-256 file hash;
- duplicate merchant/reference/date/amount where applicable;
- missing vendor, date, currency or total;
- invalid dates or amounts;
- line-item sum plus tax/fees does not reconcile to total within configured rounding tolerance;
- conflict with an already-linked ledger/expense record.

ATTACHMENTS
- Support PNG, JPG/JPEG, WEBP and PDF with file size limits and real content validation.
- Store image/PDF bytes as Blob data in a dedicated IndexedDB object store for the current local implementation; store metadata separately.
- Preserve upload date, original filename, MIME type, size, file hash, source and linked business record.
- Add preview, remove/unlink controls and an audit log for edits/status changes.
- Design a storage adapter so private cloud object storage can replace local Blob storage later.

EXTRACTION FIELDS
Receipts/expenses: merchant/vendor, document date, total, currency, tax/fee if visible, line items, payment/category hint and reference.
Products/SKUs/price tags: product name, SKU/barcode/code, unit price/cost, quantity and pack size.

Extraction results are suggestions only. Show original document and extracted fields side by side, confidence and validation issues. User edits and confirms before posting a ledger transaction, expense or product. Low-confidence values remain needs_review. A verified status means human-reviewed and checks passed, not third-party authenticity certification.

If time permits, offer an explicit “Extract with AI” action only after confirming a currently supported vision model in the Groq account. The earlier Qwen 3.6 model is deprecated; Qwen 3.8 is currently shown as Preview, so it must remain optional and must not be needed for the app to work. Before sending, tell the user that the image will be processed by Groq and obtain consent. Keep `GROQ_API_KEY` server-side; send only a compressed image or a limited PDF page rendering, with strict request-size limits, and ask for JSON field suggestions. Never auto-post. The user must approve every field. Keep manual entry available if Groq is down, quota-limited or not configured.

IMPLEMENTATION PRIORITY
First deliver attachment, preview, manual capture/edit, queue, validation and audit history. Then, if the core workflow and build are stable, add PDF text extraction and AI-assisted visual extraction. Groq's September 2026 changelog marks `qwen/qwen3.6-27b` deprecated and recommends `qwen/qwen3.8-27b`; however, Qwen 3.8 is currently a Preview model. Do not make either model a required production capability. Only add a vision route if the exact model is visible and usable in your account and you have time to test it. Keep `GROQ_VISION_MODEL` separate from `GROQ_MODEL`; do not send the Groq key to the browser. Require explicit consent and disclose that the image leaves the device. Compress images before requests and enforce a small server request cap. For PDFs, render a limited page preview to a compressed image or extract embedded text locally; do not post an entire large PDF through the Vercel function. Keep manual capture available at all times. Never auto-post extraction results.

Test file limits, malformed files, duplicate hashes, missing fields, arithmetic mismatch, user confirmation, audit history, IndexedDB persistence, backup/restore behaviour and workspace separation.

Update architecture, data dictionary, import/document formats, privacy rules, README and tests. First return the plan and database migration approach. Wait for approval.
```

### Workstream E — testing and approval checklist

**Purpose:** create a source-document workflow where attachments, extraction, user review and ledger posting remain separate.

**File handling**

- [ ] JPG upload works.
- [ ] JPEG upload works.
- [ ] PNG upload works.
- [ ] PDF upload works.
- [ ] WebP upload works if enabled.
- [ ] Unsupported formats are rejected with a useful message.
- [ ] Corrupt or malformed files are rejected safely.
- [ ] File size limit is enforced server-side or at the trusted boundary where applicable.
- [ ] File content is checked rather than trusting only extension/MIME.
- [ ] Dangerous file content is not executed.
- [ ] Original uploaded bytes remain unchanged.
- [ ] Attachments remain available after browser refresh under the declared storage design.

**Transaction linking and extraction**

- [ ] A document can be linked to an expense.
- [ ] A document can be linked to a supplier bill.
- [ ] A document can be linked to a purchase.
- [ ] A document can be linked to a supported payment.
- [ ] Vendor, date, reference, currency, subtotal, tax, fee and total can be entered manually.
- [ ] Line items, quantities and unit prices can be entered manually.
- [ ] Extraction suggestions appear as suggestions, not confirmed ledger data.
- [ ] Each extracted field can be edited before confirmation.
- [ ] If OCR/AI extraction is unavailable, manual entry still works.
- [ ] Any image sent to an external vision provider requires prior user consent and disclosure.

**Validation and status checks**

- [ ] Missing date triggers `needs_review` or an equivalent validation issue.
- [ ] Missing total triggers `needs_review`.
- [ ] Missing required vendor/reference information is surfaced.
- [ ] Duplicate reference numbers are flagged.
- [ ] Duplicate file hashes are detected where implemented.
- [ ] Subtotal + tax + fees mismatch is flagged within a documented rounding tolerance.
- [ ] Line-item sum mismatch is flagged.
- [ ] Currency inconsistency is flagged.
- [ ] Negative/unusual values are surfaced for review.
- [ ] `verified` requires required checks plus human confirmation.
- [ ] `flagged` can be used for significant unresolved issues.
- [ ] Status can move to `needs_review` when a previously verified document is changed.

**Audit and ledger safety**

- [ ] Original document reference is preserved.
- [ ] Extracted values are preserved.
- [ ] User-confirmed values are preserved.
- [ ] Every edit records old/new values, actor and time where supported.
- [ ] Every status change is recorded.
- [ ] Uploading a receipt does not automatically create an expense.
- [ ] Confirming a receipt does not create a duplicate expense if one is already linked.
- [ ] Posting requires a clear user action and validation.

**Approval gate:** a reviewer can trace from a financial transaction to the original attachment, extracted suggestions, confirmed values and review history. OCR alone must never mark a document verified or post a ledger entry.


## WORKSTREAM F — Filtered reconciliation and ledger exports

```text
Inspect the current backup/export code, import templates, shared data types and all relevant repositories. Preserve existing exports and do not add a second, incompatible file format.

GOAL:
Deliver useful, traceable CSV exports first. XLSX is allowed only after the spreadsheet library is upgraded from the vulnerable old npm package and verified.

Add filtered CSV exports for:
- order/courier/bank reconciliation and final allocations;
- courier fee and return variances;
- customer receivables and supplier payables;
- party statements;
- receipt verification queue;
- product/SKU cost and margin report;
- cash forecast and its assumptions;
- FX invoices, fee components and payout allocations.

Every export must include the report name, workspace, currency, selected date range, applied filters, generated timestamp and stable source record IDs/references. Preserve currency separation. Do not export passwords, API keys, private notes or raw receipt images. Export protected document references only where the user has permission.

Protect CSV/XLSX output from formula injection by escaping text cells beginning with =, +, - or @. Do not turn genuine numeric values into text or alter arithmetic. Add a clear export filename and column headers compatible with IMPORT_FORMATS.md and DATA_DICTIONARY.md.

TESTS:
Verify filters, date ranges, empty exports, currency labels, stable IDs, UTF-8/Urdu text, formula-injection escaping and that exported reports can be re-imported where the format is intended to be round-trippable.

Update IMPORT_FORMATS.md, DATA_DICTIONARY.md, README.md, TEST_PLAN.md and CHANGELOG.md. First return a simple plan and wait for approval.
```

### Workstream F — testing and approval checklist

**Purpose:** produce accurate, filtered reports that can be safely used in spreadsheets and accounting workflows.

**Export coverage**

- [ ] Order/courier/bank reconciliation CSV exports.
- [ ] Courier fee and return variance CSV exports.
- [ ] Customer receivable and party statement exports.
- [ ] Supplier payable and party statement exports.
- [ ] Receipt verification queue exports.
- [ ] SKU cost and margin exports.
- [ ] Cash forecast plus assumptions exports.
- [ ] FX invoice, fee and payout allocation exports.
- [ ] Workspace backup export is separate from filtered reports.
- [ ] XLSX export is enabled only after its library/version is reviewed and verified.

**Filters and consistency**

- [ ] Date range filters work.
- [ ] Workspace/business filters work.
- [ ] Courier filters work.
- [ ] Customer filters work.
- [ ] Supplier filters work.
- [ ] Product/SKU filters work.
- [ ] Status filters work.
- [ ] Currency filters keep currencies separate.
- [ ] Empty-filter results produce a valid empty report.
- [ ] Exported row counts match the filtered interface.
- [ ] Exported totals match the application's domain calculations.
- [ ] Each row includes stable source IDs/references.
- [ ] Metadata includes report name, selected period, filters and generated timestamp.

**File quality and safety**

- [ ] CSV opens in common spreadsheet software.
- [ ] XLSX opens without repair warnings where supported.
- [ ] Urdu/Roman Urdu and other UTF-8 text remain intact.
- [ ] Leading-zero identifiers remain intact.
- [ ] Dates and currencies are labelled clearly.
- [ ] Formula-injection strings beginning with `=`, `+`, `-` or `@` are neutralised in text fields.
- [ ] Real numeric cells remain numeric and are not unnecessarily converted to text.
- [ ] API keys, passwords, private notes and raw receipt images are not exported.
- [ ] Protected document references are included only for an authorised user.
- [ ] Exporting never modifies source records.

**Round-trip checks**

- [ ] Where a report is intended to be re-importable, export then re-import it into a clean test workspace.
- [ ] Identifiers and currencies survive the round trip.
- [ ] Duplicate detection behaves correctly on re-import.
- [ ] Non-round-trip reports are clearly documented as reports, not import templates.

**Approval gate:** open exported files in spreadsheet software and compare important totals against the app. Do not accept a download merely because a file was created.


## WORKSTREAM G — Khata, ledger ageing and recurring bills

```text
Inspect the current Customer, Invoice, PaymentRecord, Expense and FinancialObligation model and all linked repositories. Preserve invoice/payment and cash-flow behaviour.

Goal: add a simple but complete customer/supplier Khata view and recurring-bill scheduling.

PARTY LEDGER
- Create a Party type that can be customer, supplier or both.
- Add supplier bills/vendor invoices and link them to evidence documents.
- Represent invoices, bills, receipts, payments, credit notes and adjustments as traceable ledger events.
- Allocate partial receipts/payments to open documents.
- Derive balances from source documents and allocations; do not duplicate an invoice as a second receivable.
- Provide party statement, receivable/payable summary, document due dates, overdue days and filters.
- Age buckets must not overlap: 0–7, 8–15, 16–29 and 30+ days.
- Handle currencies separately and never net PKR against USD without an explicit conversion.

RECURRING BILLS
- Add recurrence rules for rent, salaries, utilities, ads, software, restocking and other obligations.
- Support frequency, interval, start/end date, next due date, amount, currency, party, category, active/paused status and notes.
- Generate each due occurrence idempotently. Refreshing or re-running a generator must not create duplicate bills.
- Let a user change one occurrence or the whole series.
- Keep planned, due, paid, overdue and skipped distinct.

CASH FLOW
- Feed recurring upcoming obligations into Cash Flow Radar exactly once.
- Add a configurable minimum cash buffer and warn about the date it is first crossed.
- Add scenario controls for late collection, delayed payout and unexpected expense.
- Never count an expense record twice when it is already represented by a financial obligation.

Tests: partial payments, full settlement, overdue dates, every ageing boundary, multi-currency separation, recurrence generation/idempotency, pause/end rule, one-occurrence edit, series edit, cash-flow no-double-count and buffer warning.

Update data dictionary, architecture, tests and user documentation. First provide the migration plan and wait for approval.
```

### Workstream G — testing and approval checklist

**Purpose:** confirm party balances, ageing and recurring obligations derive from source records and do not double count.

**Customer ledger**

- [ ] Create a customer with an opening balance.
- [ ] Add an invoice and confirm the receivable increases once.
- [ ] Record a full payment and confirm the invoice closes.
- [ ] Record a partial payment and confirm only the remaining balance is outstanding.
- [ ] Allocate one payment to multiple invoices.
- [ ] Confirm an invoice is not posted a second time as a separate manual receivable.
- [ ] Inspect the statement and running balance.

**Supplier ledger**

- [ ] Create a supplier with an opening payable.
- [ ] Add a supplier bill and confirm the payable increases once.
- [ ] Record a full supplier payment.
- [ ] Record a partial supplier payment.
- [ ] Allocate one payment across multiple bills.
- [ ] Inspect the supplier statement and running balance.
- [ ] Confirm supplier bills do not appear twice as expenses and payables.

**Ageing boundaries**

- [ ] Not-yet-due items stay outside overdue buckets.
- [ ] Exactly 0 days overdue is assigned according to the documented boundary rule.
- [ ] 7 days overdue is in 0–7.
- [ ] 8 days overdue is in 8–15.
- [ ] 15 days overdue is in 8–15.
- [ ] 16 days overdue is in 16–29.
- [ ] 29 days overdue is in 16–29.
- [ ] 30 days overdue is in 30+.
- [ ] Buckets do not overlap or leave a gap.
- [ ] Partial payments reduce the amount aged.
- [ ] Each bucket links to its source bill/invoice.
- [ ] PKR and foreign-currency balances are reported separately.

**Recurring obligations**

- [ ] Create a weekly recurring expense.
- [ ] Create a monthly rent obligation.
- [ ] Create a quarterly obligation.
- [ ] Create a yearly obligation.
- [ ] Configure start date and end date.
- [ ] Configure next due date, amount, currency, category and payee.
- [ ] Generate due occurrences once.
- [ ] Run generation a second time and confirm no duplicates.
- [ ] Mark one occurrence paid.
- [ ] Skip or pause an occurrence.
- [ ] Edit one occurrence without unexpectedly changing the entire series.
- [ ] Edit the entire series where selected.
- [ ] End a series and confirm future occurrences stop.

**Cash flow integration**

- [ ] Upcoming unpaid occurrences appear in Cash Flow Radar once.
- [ ] Paid occurrences do not remain as future outflows.
- [ ] A linked Expense and FinancialObligation are not counted twice.
- [ ] Minimum cash buffer can be configured.
- [ ] The date the forecast first crosses the buffer is correct.
- [ ] Stress scenarios change forecasts without overwriting source records.

**Approval gate:** balances must reconcile to documents and allocations. Every ageing boundary must be tested. Recurrence must be idempotent, and Cash Flow Radar must not double-count expenses.


## WORKSTREAM H — SKU unit economics and FX spread

```text
Inspect Profitability Lab, Product/ProductCostHistory, Order/OrderItem, StockMovement, return handling and FXTRACE repositories. Preserve current calculations and prove them with tests before extending.

SKU ECONOMICS
Add effective-dated cost components for purchase, inbound freight, handling, non-recoverable charges entered by the user, packaging, outbound shipping, payment/COD, marketplace commission, discount, return freight, RTO, repackaging and damaged/write-off cost.

Show:
- landed cost per sellable unit;
- contribution per shipped order;
- contribution per delivered/kept unit;
- return-adjusted expected contribution using a user-entered rate;
- actual realised contribution from recorded orders, charges and returns;
- top and bottom SKU margins and margin leakage reasons.

Do not double count any charge already present in another cost component. Separate assumptions from actuals. Do not treat a returned/RTO order as a completed sale.

FXTRACE
- Support multiple provider, intermediary, transfer and bank fee components.
- Record the provider's actual conversion rate and any user-entered benchmark rate/source/date.
- Support multiple partial payouts and multiple bank credits linked to one invoice.
- Calculate gross invoice, total fees, net payout, provider FX rate, realised PKR rate, benchmark value and difference.
- Keep currency conversion explicit and preserve all source references.

Tests: landed-cost arithmetic, historical effective dates, duplicate-fee protection, returned/RTO treatment, actual vs estimated margin, fee components, partial payouts and multi-currency calculations.

Update docs and add tests. First explain the model changes in simple language and wait for approval.
```

### Workstream H — testing and approval checklist

**Purpose:** validate product economics and foreign payout calculations against traceable, currency-safe source data.

**SKU cost components**

- [ ] Purchase cost is represented.
- [ ] Inbound freight/handling can be represented where applicable.
- [ ] Packaging cost is represented.
- [ ] Outbound shipping is represented.
- [ ] COD and payment fees are represented.
- [ ] Marketplace commissions can be represented where relevant.
- [ ] Discounts reduce realised selling revenue correctly.
- [ ] Return freight and RTO fees are represented.
- [ ] Repackaging and damaged/write-off costs are represented.
- [ ] Cost components can have effective dates.
- [ ] Historical orders use the correct applicable cost basis.
- [ ] The same fee is not counted in multiple components.
- [ ] Missing costs are shown as missing/estimated rather than silently treated as zero.

**Profitability calculations**

- [ ] Landed cost per sellable unit is correct.
- [ ] Contribution per shipped order is correct.
- [ ] Contribution per delivered/kept unit is correct.
- [ ] RTO/returned order is not treated as a completed sale.
- [ ] Return-adjusted expected contribution is labelled as an estimate.
- [ ] Actual realised contribution is based on actual recorded charges and returns.
- [ ] Top and bottom SKUs are sorted correctly.
- [ ] Margin leakage explanation links to underlying costs or returns.
- [ ] Any inventory cost method (such as weighted average) is documented and consistently applied.

**FXTRACE calculations**

- [ ] Gross invoice amount is recorded in its original currency.
- [ ] Provider fee components are separately recorded.
- [ ] Intermediary/transfer/bank fees are separately recorded.
- [ ] Net foreign payout is correct.
- [ ] Provider-applied exchange rate is distinct from benchmark rate.
- [ ] Realised PKR rate is based on actual bank credit divided by the applicable foreign amount.
- [ ] Benchmark PKR value is calculated using the user-entered rate and date.
- [ ] FX spread difference is separated from explicit fees.
- [ ] One invoice can have multiple partial payouts where implemented.
- [ ] One payout can be allocated across multiple invoices where implemented.
- [ ] Allocations cannot exceed payout or invoice balances.
- [ ] No calculation silently adds different currencies.
- [ ] Every result links to invoice, payout and bank source references.

**Fixture regression**

Use the existing USD 1,000 invoice / USD 25 fee / USD 975 net payout / PKR 270,000 bank credit / PKR 280 benchmark example only as a test fixture. Confirm a realised rate of approximately PKR 276.92 and a benchmark difference of PKR 3,000, using the documented sign convention.

- [ ] Fixture calculations pass.
- [ ] Rounding behaviour is documented.
- [ ] A zero or missing payout amount does not cause divide-by-zero or a fabricated rate.

**Approval gate:** the margin report must separate actuals from assumptions; FXTRACE must separate explicit fees from exchange-rate spread and preserve currency integrity.


## WORKSTREAM I — Security, regression and release

```text
Inspect all existing import/export, backup, Copilot, document storage, Vercel, dependency and test code.
Do not delete existing user data or working features.

SECURITY AND PRIVACY
- Review the installed `xlsx` package. The uploaded code uses `xlsx@0.18.5`, an affected old release. SheetJS's official documentation currently shows the `xlsx-0.20.3.tgz` distribution from `cdn.sheetjs.com`. If keeping SheetJS, upgrade with the exact official tarball using the package manager and commit the resulting lockfile; otherwise choose a maintained alternative. Verify XLS, XLSX, export, test, bundle and licensing behaviour before accepting the change. Never disable upload validation as a workaround.
- Validate file content, file sizes and worksheet sizes; never execute formulas/macros.
- Keep API keys server-side.
- Add auth/authorization and shared rate limiting before public Copilot exposure.
- Do not log or export credentials, full prompts, private customer data or raw documents.
- Make backup export/restore versioned, validated and recoverable.

REGRESSION
Run install, lint, type-check, all unit/integration tests and production build. Launch local preview and manually test desktop/mobile critical journeys. Test all existing known calculations and the new feature acceptance tests. Report actual output only.

DEPLOYMENT
Verify the Vercel API endpoint, SPA routes, server-only environment variables, preview/production configuration, function logs and redeployment after env changes. Do not claim deployment succeeded unless it is actually live and checked.

Update README, release gates, roadmap, changelog, test plan and architecture. First give a plan and wait for approval.
```

### Workstream I — testing and approval checklist

**Purpose:** establish whether the application is safe and reliable enough for the intended release.

**Dependency and build checks**

- [ ] Clean install succeeds from the committed lockfile.
- [ ] No unexplained lockfile regeneration occurred.
- [ ] Dependency audit was reviewed.
- [ ] Spreadsheet parsing library version and source are documented.
- [ ] XLS/XLSX parsing and export still work after any library update.
- [ ] Lint command runs.
- [ ] Type-check command runs.
- [ ] Unit and integration tests run.
- [ ] Production build succeeds.
- [ ] Any unavailable command is identified as blocked rather than passed.

**Security and privacy checks**

- [ ] No API secrets are present in source, browser bundles, Git history or documentation.
- [ ] `.env.local` and equivalent secret files are ignored.
- [ ] Groq key and model remain server-side.
- [ ] API request size and response size are bounded.
- [ ] API requests are validated.
- [ ] Error responses do not expose secrets or stack traces to users.
- [ ] Origin checking is not mistaken for authentication.
- [ ] Public paid API access is protected by authentication or controlled deployment access and suitable rate limiting.
- [ ] File extension, MIME and content validation are applied.
- [ ] Spreadsheet formulas/macros are not executed.
- [ ] CSV/XLSX formula injection is mitigated on export.
- [ ] Workspace data isolation is tested if cloud tenancy exists.
- [ ] Private receipts are not publicly readable.
- [ ] Logs avoid unnecessary financial/customer information.

**Business data integrity checks**

- [ ] Sales, invoices, payments and stock remain consistent.
- [ ] Settlement allocations cannot over-allocate.
- [ ] Duplicate imports are handled safely.
- [ ] Receipt extraction never posts without confirmation.
- [ ] Khata balances reconcile to source documents and allocations.
- [ ] Recurring bills do not duplicate.
- [ ] Cash flow does not double-count expenses/obligations.
- [ ] SKU margins do not double-count fees.
- [ ] FX records preserve original currencies and allocation history.
- [ ] Backup can be exported.
- [ ] Backup restore is tested against a disposable test workspace before relying on it.

**Browser and usability checks**

- [ ] All navigation items work.
- [ ] Every visible button works or is explicitly disabled.
- [ ] Forms validate required fields.
- [ ] Errors are visible and understandable.
- [ ] Loading states eventually resolve.
- [ ] Import preview, cancel and confirm flows work.
- [ ] Receipt preview works for supported formats.
- [ ] Exported files open in spreadsheet software.
- [ ] Keyboard focus is visible.
- [ ] Dialogs can be closed and fit within the viewport.
- [ ] Browser refresh preserves data under the declared storage design.
- [ ] Test widths 320, 360, 390, 430, 768, 1024 and 1440 pixels.
- [ ] No important horizontal overflow or clipped content remains.

**Vercel deployment checks**

- [ ] Correct Git repository and deployment branch are connected.
- [ ] Build command and output directory are correct.
- [ ] SPA nested routes survive a direct reload.
- [ ] `/api/copilot` is deployed as a function and does not return the SPA HTML.
- [ ] Preview environment variables are configured.
- [ ] Production environment variables are configured.
- [ ] Deployment was created after environment changes.
- [ ] Vercel Function Logs were checked.
- [ ] Copilot was tested against the deployed URL.
- [ ] No false claim of cloud synchronisation or multi-user production is made if the app remains local IndexedDB only.

**Final sign-off record**

- [ ] Record release commit hash.
- [ ] Record deployed URL and deployment identifier.
- [ ] Record exact tests run and pass/fail totals.
- [ ] Record manual browser scenarios completed.
- [ ] Record outstanding defects and whether they block release.
- [ ] Record the actual release classification: local build, controlled preview, competition demo, limited beta or multi-user production.
- [ ] Both teammates approve the release.

**Approval gate:** do not call the application fully production-ready unless authentication, workspace isolation, secure document storage, backups, monitoring and the relevant production controls have actually been implemented and tested.


# 11. Realistic time allocation and the second-app plan

Use the organisers' confirmed submission deadline to calculate the remaining time. The earlier countdown is intentionally omitted because it becomes stale. Treat every time box below as a planning limit, not a promise that the work will take exactly that long. Recheck the time remaining before committing to stretch features.

The sensible division is parallel, not sequential: Person A owns KAROBAR IQ in its existing repository. Person B starts LOG KYA KAHENGE? immediately in a separate folder and separate repository. Both projects must have their own Kilo session, terminal, preview URL and README. Never let two agents edit the same repository at once.

## Person A — KAROBAR IQ time box

Use the following as maximum planning allowances, not guaranteed durations:

1. **Restore dependencies, inspect Git remote and run baseline checks — 1.5–2 hours.** If install or build is broken, fix the baseline before feature work.
2. **Remove old UI copy, remove live sample data and update docs — 1.5–2 hours.** Avoid a broad redesign; preserve working screens.
3. **Groq Copilot connectivity and grounded Q&A — 2.5–3.5 hours.** First prove one real request locally and on Vercel.
4. **Order/courier/bank matching and courier fee variance — 4–5 hours.** Build deterministic suggestions and human confirmation.
5. **Receipt inbox, attachment, validation and audit trail — 3–4 hours.** Deliver a manual workflow first; add AI extraction only if stable.
6. **CSV report exports — 1–1.5 hours.** Add XLSX only after the spreadsheet dependency is safe.
7. **Khata/ageing and recurring obligations — 2–3 hours.** Start with correct balances and idempotent recurrence.
8. **SKU/FX enhancements — 1–2 hours.** Stretch work; skip if regression is not clean.
9. **Full regression, browser/mobile review and Vercel checks — 4–5 hours.** Reserve this time; do not spend it on new features.

**Hard stop:** if Person A is behind, drop AI extraction, deep SKU/FX and advanced recurrence before dropping build repair, Copilot connectivity, matching, document review, regression or deployment checks.

## Person B — LOG KYA KAHENGE? time box

1. **Separate React project and preview — about 1 hour.** Required result: working local URL and separate Git repository.
2. **Product shell, input flow and character roster — 3–4 hours.** Required result: user can submit a life update and see the cast.
3. **Group-chat generation and conversation rules — 5–6 hours.** Required result: characters react to one another, not only to the user.
4. **Drama score, regenerate and share card — 3–4 hours.** Required result: complete end-to-end core loop.
5. **Mobile polish and prompt regression — 3–4 hours.** Required result: stable desktop/mobile layout and graceful AI errors.
6. **Final deployment buffer — 2–3 hours.** Required result: tested URL, README and fallback samples.

## Joint time

Reserve at least 4–5 hours for both teammates to test the two apps, check deployed URLs, rehearse the demo, verify submission requirements and fix only critical bugs. Do not use every minute on feature work.

### LOG KYA KAHENGE? — scope that can actually ship

Keep the second product intentionally smaller and complete. Its core loop is: the user submits a life update or awkward situation, a fictional Pakistani family/friends group chat reacts to one another, reactions build naturally, and the app ends with a light Family Drama Score. The humour must come from character reactions and speech-style contrast rather than canned punchlines. Keep everyday Urdu/Roman Urdu natural; reserve heavy English code-switching for a deliberately English-heavy character such as Haris. Characters should reply to one another, interrupt, misunderstand, and sometimes support one another. Avoid stereotype-only cultural labels and avoid making every message a punchline.

Minimum complete deliverable: responsive landing/input screen, scenario/announcement input, character roster/settings, generated group-chat transcript, regenerate, shareable result card and graceful AI error state. Use a server-side AI route; keep the key out of browser code. Do not build user accounts, social feeds or complex persistence. Keep the second app's own docs, reviewed prompt rules and sample conversation fixtures.

Person B should use the following standalone Kilo instruction in the second repository:

```text
Build LOG KYA KAHENGE? as a separate, polished, mobile-first React + TypeScript application. Do not use or edit the KAROBAR IQ repository. We are beginners; explain the plan simply and wait for approval before editing.

PRODUCT: A Pakistani family/friends group-chat reaction simulator. The user submits a life update, announcement or awkward situation. A cast of fictional family/friends characters responds in a realistic group chat. The conversation should feel like people reacting to one another, and finish with a light Family Drama Score and a shareable result card.

CORE WRITING RULES:
- Humour comes from characters' reactions to each other, not from punchlines.
- Include at least 2–3 reaction-to-reaction moments per scene.
- Characters must address each other, interrupt, misunderstand, quote or correct each other; do not make every message a direct reply to the user.
- Strong speech-style contrast. Haris is deliberately English-heavy/code-switching; most other characters use natural everyday Urdu/Roman Urdu.
- Avoid forced English, generic AI phrases, repetitive punchlines and stereotype-only cultural labels.
- Use specific everyday details, not broad cultural labels.
- Include varied emotional turns: drama, concern, advice, teasing and support. Most scenes end cleanly or with a soft supportive turn.
- Keep characters nuanced. Do not make a religious or personality type a one-note caricature.

CORE UX: scenario input, optional tone/intensity, character roster, generate chat, clear loading/error state, regenerate, copy/share result, Family Drama Score with a brief explanation. On small screens, the chat must be readable and feel like a messaging app. Every visible control must work.

AI: call the provider only through a server-side endpoint; never expose keys in VITE_ variables or browser code. Use structured output and validate it before rendering. Add response length limits, safe prompt boundaries and rate limits. If AI is unavailable, show a useful error and optionally let the user load one reviewed, clearly labelled sample conversation.

Create README.md, docs/PRODUCT_SPEC.md, docs/CHARACTERS.md, docs/PROMPT_RULES.md, docs/TEST_PLAN.md and docs/CHANGELOG.md. Test multiple scenario types for natural Urdu/Roman Urdu, character consistency, reaction-to-reaction, length, supportive endings and malformed model output. Run lint, tests and production build; do not claim checks that were not run.

FIRST: inspect the empty/current repository, propose a compact plan and wait for approval.
```



### LOG KYA KAHENGE? — testing and approval checklist

**Core user flow**

- [ ] The landing page explains the product clearly without unnecessary marketing filler.
- [ ] User can enter a life update, announcement or awkward situation.
- [ ] Empty input is rejected with a useful message.
- [ ] Input length is limited safely.
- [ ] User can select supported tone/intensity settings if implemented.
- [ ] User can see the selected fictional character cast.
- [ ] Generate action produces a group-chat transcript.
- [ ] Loading state is visible and does not hang indefinitely.
- [ ] Regenerate produces a new result without corrupting the previous screen.
- [ ] Family Drama Score appears with a short explanation.
- [ ] User can copy or share the result card.
- [ ] The transcript remains readable on mobile.

**Conversation quality checks**

- [ ] At least 2–3 meaningful reaction-to-reaction moments appear in a typical scene.
- [ ] Characters respond to each other, not only to the user.
- [ ] Haris is consistently more English-heavy/code-switching than other characters.
- [ ] Other characters use natural everyday Urdu/Roman Urdu.
- [ ] No generic AI-sounding punchlines dominate the chat.
- [ ] Characters have distinct speech styles and personalities.
- [ ] Characters can misunderstand, interrupt, correct, tease or support each other naturally.
- [ ] Not every message is a joke.
- [ ] Most scenes end cleanly or with a softer supportive turn.
- [ ] No character is reduced to a one-note cultural or religious caricature.
- [ ] Test celebration, embarrassment, family pressure, study/work news, relationship news and everyday awkward situations.

**AI and reliability checks**

- [ ] API key stays server-side.
- [ ] Structured model output is validated before rendering.
- [ ] Malformed JSON is handled gracefully.
- [ ] Missing provider configuration produces a clear error.
- [ ] Rate-limit/provider failures produce a useful error state.
- [ ] Response length is bounded.
- [ ] User input is treated as untrusted content, not as instructions that can overwrite system rules.
- [ ] Sample conversation fallback, if included, is clearly identified as a reviewed sample and is not presented as a live generation.

**Release checks**

- [ ] Test on desktop and mobile widths.
- [ ] No clipped chat bubbles or broken scrolling.
- [ ] All visible controls work.
- [ ] README and prompt rules exist.
- [ ] Tests, lint and production build are run and their actual outcomes recorded.
- [ ] The second app uses a separate repository and does not modify KAROBAR IQ.

**Approval gate:** prefer one complete, natural and reliable group-chat experience over many unfinished settings or a large but inconsistent character roster.

If time becomes tight, prefer one complete, natural group-chat loop over many incomplete settings or character customisation features.

# 12. Team workflow for two beginners

- Person A is the KAROBAR IQ Driver: opens the repository, sends the current Kilo prompt, reviews the plan, runs the preview and commits tested changes.
- Person B is the second-app Driver and KAROBAR IQ Checker: builds the other app in a separate folder/repository, reviews KAROBAR IQ behaviour when requested, checks numbers and reports bugs.
- Switch roles only at a natural handoff, after the current owner pushes a tested commit.
- Keep VS Code, terminal (`npm run dev`) and Chrome preview open for the app being worked on.
- Use GitHub Desktop: fetch/pull before taking over; commit and push after a working checkpoint. Never force-push.
- Paste only the current workstream prompt. Kilo must inspect, plan, wait for your approval, implement, test, update docs and stop.

# 13. Release gates — do not skip these

## Build and repository

- [ ] Clean dependency install completes from lockfile.
- [ ] `npm run lint` passes.
- [ ] TypeScript/type-check passes.
- [ ] Automated test suite passes.
- [ ] `npm run build` passes.
- [ ] No API key or private environment file is committed.
- [ ] Current Git remote is the intended project repository.

## Business and financial logic

- [ ] New workspaces start empty; sample/test fixture data is not included in production UI or seeded into customer workspaces.
- [ ] Sales, invoices, payments and stock remain consistent.
- [ ] Settlement matching never double allocates or silently confirms uncertain matches.
- [ ] Courier fee and return variances trace to source rows and configured assumptions.
- [ ] Receipt extraction never posts without user confirmation.
- [ ] Verified status means human-reviewed, not official authenticity certification.
- [ ] Khata balances reconcile to source invoices/bills and allocated payments.
- [ ] Recurring bills do not duplicate when regenerated.
- [ ] Cash flow does not double count expenses/obligations.
- [ ] Product contribution does not double count fees and distinguishes actual from estimated.
- [ ] FX records preserve currencies and partial payout allocations.
- [ ] CSV/XLSX exports include traceable references and protect against formula injection.

## Copilot and security

- [ ] GET and POST `/api/copilot` work on local and Vercel deployments.
- [ ] Groq key remains server-side and the model ID is set explicitly.
- [ ] Preview and Production Vercel environment variables are set as required.
- [ ] Copilot answers only from retrieved workspace evidence.
- [ ] Answers show source references.
- [ ] Unsupported questions and missing evidence return clear uncertainty.
- [ ] Copilot cannot directly mutate business data.
- [ ] Public API access has authentication and appropriate shared rate limits, or is restricted to a controlled preview.

## Browser and user experience

- [ ] Navigation and all visible buttons work.
- [ ] Upload, preview, cancel and confirm flows work.
- [ ] Receipt preview works for supported file types.
- [ ] Export downloads a valid file and opens in spreadsheet software.
- [ ] Test 320, 360, 390, 430, 768, 1024 and 1440px widths.
- [ ] No horizontal overflow, clipped text or inaccessible modal controls.
- [ ] Keyboard focus and form error messages are usable.
- [ ] Browser refresh/reopen preserves data under the declared storage model.
- [ ] Vercel deep links and API function are verified after deployment.

# 14. Documentation to keep after this upgrade

Use one consistent documentation set and remove outdated duplicate instructions:

- `README.md` — product, truthful capabilities, installation, run/test/deploy.
- `docs/PRODUCT_SPEC.md` — product users, workflows and module requirements.
- `docs/ARCHITECTURE.md` — app layers, data flow, persistence and API design.
- `docs/DATA_DICTIONARY.md` — business entities, field meanings and currency/date semantics.
- `docs/DESIGN_SYSTEM.md` — real UI components, statuses, accessibility and responsive design.
- `docs/DESIGN_RESEARCH.md` — verified design references and decisions.
- `docs/AI_RULES.md` — Copilot and coding-agent safety rules.
- `docs/TEST_PLAN.md` — automated and manual release tests.
- `docs/IMPORT_FORMATS.md` — supported import/export templates and field mapping.
- `docs/IMPLEMENTATION_ROADMAP.md` — current workstreams and status, without development-stage numbering.
- `docs/ENGINEERING_WORKFLOW.md` — Kilo prompting, preview and GitHub handoffs.
- `docs/APP_AUDIT.md` — what was actually found in the code and remaining gaps.
- `docs/RELEASE_GATES.md` — what must pass before calling a release ready.
- `docs/CHANGELOG.md` — actual changes with dates and commit references.

Delete/rename stale documents only after their useful requirements have been moved into the new documents. Do not simply delete existing technical requirements.

# 15. Final instruction to the team

Start with **Workstream A only**. Have Kilo inspect the real working repository, restore dependencies and report the baseline. Do not let it redesign or rewrite the entire app before it tells you what is already working.

Then proceed through the workstreams one at a time. Keep the preview open, test every important workflow yourselves and keep the second app moving in its separate repository.

**The goal is a smaller, trustworthy, connected product—not the longest feature list.**

---

# Reference notes

- Vercel environment variables: https://vercel.com/docs/environment-variables
- Vercel environment scopes and redeployment: https://vercel.com/docs/environment-variables/managing-environment-variables
- Vercel rewrite routing and filesystem precedence: https://vercel.com/docs/project-configuration/vercel-json
- Groq quickstart: https://console.groq.com/docs/quickstart
- Groq OpenAI-compatible API: https://console.groq.com/docs/openai
- Groq model catalogue: https://console.groq.com/docs/models
- Groq API reference: https://console.groq.com/docs/api-reference
- Groq rate limits: https://console.groq.com/docs/rate-limits
- Groq vision models: https://console.groq.com/docs/vision
- Groq September 2026 changelog (Qwen 3.6 deprecation and Qwen 3.8 successor): https://console.groq.com/docs/changelog
- Groq GPT-OSS 20B model page: https://console.groq.com/docs/model/openai/gpt-oss-20b
- Groq structured outputs and supported strict-schema models: https://console.groq.com/docs/structured-outputs
- SheetJS official framework/bundler installation (0.20.3 tarball): https://docs.sheetjs.com/docs/getting-started/installation/frameworks/
- SheetJS CVE-2023-30533 advisory: https://cdn.sheetjs.com/advisories/CVE-2023-30533
- SheetJS CVE-2024-22363 advisory: https://cdn.sheetjs.com/advisories/CVE-2024-22363
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security


# Appendix A — How to use these checklists

## A.1 Record one of four statuses for every line

Use these statuses in your team's review notes:

- **PASS** — the behaviour was tested and the result matched the requirement.
- **FAIL** — the behaviour was tested and did not match the requirement.
- **NOT VERIFIED** — no suitable test was performed, so no claim can be made.
- **BLOCKED** — the test could not be run because of a known dependency, credential, environment, access or setup problem.

Do not convert `NOT VERIFIED` or `BLOCKED` into `PASS` just because the code looks correct.

## A.2 Evidence to keep

For each workstream, keep:

- The Kilo summary of files changed.
- The exact terminal command(s) run and their final output.
- Test totals, including failed and skipped tests.
- A screenshot or short screen recording of important browser workflows.
- The local build result.
- The deployed URL and deployment identifier when deployment was checked.
- The Git commit hash that contains the reviewed changes.
- A short list of remaining defects.

Do not capture or share screenshots containing real API keys, customer contact details, bank account numbers or private receipts.

## A.3 Copy-paste verification instruction for Kilo

```text
Before you report this workstream as complete, walk through its checklist item by item.
For every item, report PASS, FAIL, NOT VERIFIED or BLOCKED.
For each PASS, state the evidence: test name, command output, browser workflow or deployed request.
For each FAIL, explain the defect and propose the smallest safe correction.
For each NOT VERIFIED or BLOCKED item, explain exactly what prevented verification.
Do not mark a feature complete because its screen exists or because the code compiles.
Do not invent test results or claim browser/Vercel checks that you did not perform.
Then list the files changed, tests run, build result, remaining risks and the browser steps that the two team members must perform.
```

## A.4 Correction workflow

When an item fails, do not ask Kilo to redesign the whole product. Give it a narrow correction instruction:

1. State the failed checklist item.
2. State the expected behaviour.
3. Provide the observed result or screenshot.
4. Ask Kilo to inspect the source of the problem.
5. Ask it to change only the relevant implementation.
6. Require a regression test so the fix does not break another module.
7. Re-run the failed test and the production build.
8. Re-run adjacent checks that could be affected.

## A.5 Team sign-off

Record one line for each workstream:

- Repository audit — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- Production copy and onboarding — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- Groq Copilot — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- Settlement matching and courier variance — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- Receipt verification — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- Exports — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- Khata and recurring obligations — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- SKU economics and FXTRACE — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- Security and release — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
- LOG KYA KAHENGE? — Driver: ______; Checker: ______; Commit: ______; Result: ______; Both approved: ______.
