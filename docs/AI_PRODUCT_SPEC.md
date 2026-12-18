# KAROBAR IQ — AI Product Specification

**Current implementation:** `server/copilot-core.mjs`, `server/copilot.mjs`, `api/copilot.js`, `src/services/copilot.ts`, `src/domain/commandCentre.ts`, `src/features/CommandCentre.tsx`.  
**Provider:** Groq (`https://api.groq.com/openai/v1/chat/completions`), configured strictly via server-only environment variables (`GROQ_API_KEY`, `GROQ_MODEL`, `COPILOT_ALLOWED_ORIGINS`). Never expose credentials in `VITE_*` variables.

**Verified boundary (2026-12-18):** Current functionality is a bounded, read-only, single-turn endpoint for four topic summaries and grounded fact-based Q&A. It is not yet the general + workspace-aware multi-turn assistant described by this target. `npm test` passed 205 Vitest tests and 8 Node Copilot tests; `npm run lint` passed. The TypeScript production build currently fails in POS repository tests; no deployed Groq/Vercel check was performed.

---

## 1. Current Baseline vs. Target Gap

### What exists today
- **Server endpoint (`/api/copilot`):** Health check (`GET`) returning non-secret capability flags (`available`, `provider`, `keyConfigured`, `modelConfigured`, `model`, `providerReachable`, `modelAvailable`) + `POST` supporting:
  - Legacy 4-topic summaries (`settlement`, `cashflow`, `profitability`, `readiness`).
  - Grounded single-turn Q&A (`mode: 'ask'` with `{ question, topic, facts[], sources[] }`).
- **Privacy & Safety:** Origin allow-list, 16 KB body limit, 20 requests / 10 min rate limit, 20 s timeout, sanitised error mapping with `requestId`, zero raw file/PII transmission, read-only system prompt.
- **Known source discrepancy (code fix deferred):** The workspace-facts builder still contains stale wording that says receipt verification is not implemented, despite the document page and repository existing. Do not treat that sentence as actual module status; correcting application code was outside this documentation-only workstream.

### What Workstream H must add
1. **Two modes in one unified assistant ("Ask KAROBAR"):**
   - **General assistant mode:** Conversational Q&A on general business writing, math, planning, explanations, and multi-turn follow-ups—without requiring a business workspace or forcing general questions into business-only facts. Never claim live web search unless a search tool is explicitly wired.
   - **Business-aware mode:** Retrieves exact figures via typed domain tools backed by KAROBAR IQ repositories/domain functions, returns source record IDs & deep links, and lets Groq summarize/explain without ever recalculating or inventing money values.
   - Auto-inferred mode with an explicit user toggle (`General` / `Workspace` / `Auto`) and clear context indicator (e.g., `"Using Shop Overview data · 1–15 Dec 2026"`).
2. **Global + Contextual Entry Points:**
   - Persistent `"Ask KAROBAR"` trigger in the application top bar.
   - Contextual starter prompts on every module (Shop Overview, Products, Purchases, Inventory, POS/Sales, Customers/Segments, Settlements, Receipts, Khata, Cash Flow, Profitability, FXTRACE, Reports/Exports).
   - Shared conversation thread model supporting: new conversation, recent threads, follow-up turns, copy answer, regenerate, stop generating, and feedback/flagging.
3. **Typed Business Tools (Deterministic Domain Layer):**
   - `get_sales_summary(dateRange, filters)`
   - `get_top_products(metric, dateRange, filters)` (units, net revenue, total contribution, unit contribution separately)
   - `get_sku_profitability(skuIds, dateRange)`
   - `get_stock_position(skuIds, locationId)`
   - `get_reorder_suggestions(locationId)`
   - `get_customer_segments(dateRange)`
   - `get_receivables_aging(filters)` & `get_payables_aging(filters)`
   - `get_settlement_issues(filters)` & `get_courier_fee_variance(filters)`
   - `get_cash_forecast(horizon, scenarioId)`
   - `get_fx_payout_summary(filters)`
   - `get_document_review_queue(filters)`
4. **Structured Draft Actions (Human-Confirmed Only):**
   - AI can prepare structured drafts (product/variant setup, purchase order, stock-count list, reconciliation review queue, customer reminder, expense category, cash-flow scenario, filtered export definition).
   - Every draft runs through application Zod/domain validators, renders a human-readable preview for editing/approval, executes through the normal repository layer, and records an audit event.
   - AI **cannot** silently post money, alter stock, issue refunds/invoices, allocate settlements, or change customer/supplier balances.
5. **Optionality Guarantee:**
   - Global/user toggle to disable AI.
   - When Groq is unavailable or disabled, only AI-specific controls hide or display an optional connection notice; all POS, inventory, finance, reconciliation, and export workflows continue working identically.
