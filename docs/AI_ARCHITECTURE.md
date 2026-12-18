# KAROBAR IQ — AI Architecture (Business Copilot on Groq)

**Status:** implemented (read-only grounded Q&A + summary explanation). No provider abstractions were built — Groq is wired directly as specified in priority order.

---

## 1. Provider & configuration

- **Provider:** Groq, via its OpenAI-compatible chat-completions API: `https://api.groq.com/openai/v1/chat/completions`.
- **Server-side environment variables (never `VITE_*`, never sent to the browser):**
  | Variable | Purpose |
  |---|---|
  | `GROQ_API_KEY` | Groq API key (Bearer auth, server only) |
  | `GROQ_MODEL` | Model ID, sent explicitly in every request (for example `openai/gpt-oss-120b`) |
  | `COPILOT_ALLOWED_ORIGINS` | Comma-separated exact origins permitted to POST (local default: `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:4173`, `http://127.0.0.1:4173`) |
- The model ID is read from `GROQ_MODEL` and included in the request body; it is never guessed or hardcoded in the request.
- Local development: `server/copilot.mjs` (loopback `127.0.0.1:3001`, Vite proxies `/api` to it).
- Vercel: `api/copilot.js` is deployed as a serverless function reading the same server env vars. `vercel.json` keeps the SPA rewrite; Vercel gives function files precedence over rewrites. **Deployment has not been verified from this workspace** — after setting/changing env vars, redeploy and verify `GET /api/copilot`.

## 2. Request flow (frontend → API → Groq)

1. The user types a free-text question in the Business Copilot (Command Centre) and presses **Ask Copilot**.
2. The frontend reads the current workspace from IndexedDB via the existing services, and the **domain layer calculates the figures deterministically** (`calculateCommandCentreSummary`, `buildWorkspaceFacts`, `buildCopilotContext`). The AI never calculates money.
3. The frontend builds a **minimal, privacy-conscious summary** (see §4) — the question plus a bounded list of `{label, value}` computed facts and source links.
4. `requestCopilotExplanation(context)` → `POST /api/copilot` (same-origin on Vercel; Vite proxy locally).
5. The server validates the payload (allow-listed fields, size limits, types), applies origin + rate-limit checks, and calls Groq with a system prompt that forbids recalculating/inventing numbers and forbids mutating records.
6. Groq returns an explanation; the server validates/slices it and returns `{ explanation, requestId }`.
7. The UI displays it clearly labelled **AI-generated**, alongside the deterministic figures it was given. The Copilot is **read-only** and cannot open/modify records.

There are two request shapes:

- **Grounded Q&A** (`mode: 'ask'`): `{ question, topic, facts[], sources[] }` — used by the question box.
- **Topic explanation** (legacy): one of four fixed topics (`settlement`, `cashflow`, `profitability`, `readiness`) with a validated aggregate summary.

## 3. Health endpoint

`GET /api/copilot` returns a field-level health object (never the key):

```json
{
  "available": true,
  "provider": "groq",
  "routeDeployed": true,
  "keyConfigured": true,
  "modelConfigured": true,
  "model": "openai/gpt-oss-120b",
  "originAllowListConfigured": true,
  "originAllowListSize": 4,
  "sameOriginAllowed": true,
  "providerReachable": true,
  "modelAvailable": true
}
```

`available` is `true` when the key and model are configured. `providerReachable` and `modelAvailable` come from a safe, non-secret call to the Groq models endpoint (`GET https://api.groq.com/openai/v1/models`) using the configured key; they report whether the provider is reachable and whether `GROQ_MODEL` is among the models available to that account. A successful health response does **not** prove a full conversation works — use a real question to verify that.

**Origins:** same-origin requests (frontend and API on the same domain, as on Vercel) are allowed automatically. Cross-origin browser requests are allowed only when their `Origin` is in `COPILOT_ALLOWED_ORIGINS`; local development origins (`localhost`/`127.0.0.1` on Vite ports) are included by default. `COPILOT_ALLOWED_ORIGINS` is therefore optional for a same-domain Vercel deployment but must contain the exact deployed origin if the frontend calls the API from a different origin.

**Model selection:** the API key does not select a model. The owner must set `GROQ_MODEL` to a model ID currently available to their Groq account (check the model list in the Groq console). The server sends `GROQ_MODEL` explicitly in every request and never hardcodes a model. `GET /api/copilot` reports `modelAvailable` so a misconfigured model is visible.

## 4. What is sent to the model (privacy)

**Sent:** the user's question (≤500 chars); a bounded list (≤40) of `{label, value}` computed business facts (totals, counts, statuses, low-stock names, unpaid record IDs, readiness components, FX counts); up to 20 `{label, path}` source links.

**Never sent:** raw bank statements, uploaded spreadsheets/workbooks, customer phone numbers/emails/addresses, bank account numbers, full receipt images, raw files, credentials, or arbitrary record payloads. Unknown fields are dropped by the server's normaliser before anything reaches Groq.

## 5. Error handling & reliability

- **Validation:** strict payload normalisation (types, ranges, lengths); body limit 16 KB; response sliced to 4000 chars.
- **Timeouts:** 20 s per provider request.
- **Rate limiting:** best-effort per-IP, in-memory (20 requests / 10 min); resets on cold start (not a substitute for authenticated, distributed limiting).
- **Error mapping (sanitised, with `requestId`):**
  - missing key/model → `503 Copilot is not configured on the server.`
  - invalid API key → `502 … rejected the server API key.`
  - model unavailable → `502 … model is unavailable for this account.`
  - rate limit → `429 … rate limit was reached.`
  - provider outage / network → `502 … could not be reached.`
  - timeout → `502 … timed out.`
  - invalid/empty provider response → `502 … no usable explanation.`
  - invalid client payload → `400`
  - disallowed origin → `403`
  - body too large → `413`
- **Logging:** structured, sanitised (`event`, `requestId`, provider HTTP status/code) — never the key or provider payload.
- The rest of the app works when the Copilot is unavailable.

## 6. Model behaviour rules (system prompt)

- Answer only from supplied computed facts; quote money amounts exactly; do not recalculate, add or invent figures.
- State clearly when the data is insufficient instead of guessing.
- Read-only: never create/edit/delete/verify/approve records; never imply a change was made.
- Never claim bank verification, credit ratings, loan eligibility or official documents.

## 7. Test status

- Node API tests (`server/copilot-core-check.mjs`): health fields + no credential leak, missing key/model, cross-origin rejection, Groq URL/model/payload allow-list, grounded ask payload, invalid topics/payloads, provider error mapping (rate limit, invalid key, model not found, empty response, network throw) — all passing.
- Vitest (`phase9`): Copilot context building and allow-listing.
- **Live Groq smoke test performed** against the configured key/model: a grounded question ("How many courier settlement amounts remain unpaid?") returned the correct deterministic result (1 unpaid line → O-103, PKR 250), and an unsupported question returned an explicit "not in the data" answer.
