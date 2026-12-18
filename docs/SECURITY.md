# KAROBAR IQ — Security & Privacy

**Status:** describes the current local/limited-beta implementation. It is not yet a multi-user cloud product.

---

## 1. Secrets

- `GROQ_API_KEY` and `GROQ_MODEL` are **server-side only** (`api/copilot.js` on Vercel; `server/copilot.mjs` locally).
- `.env.local` is gitignored; `.env.example` contains placeholders only.
- **No `VITE_` secret** is used. The key is never sent to the browser, never returned by `/api/copilot`, never placed in prompts, and never logged.
- `GET /api/copilot` returns configuration booleans plus the model id — never the key.
- If a key is ever exposed (chat, commit, screenshot), rotate it immediately.

## 2. Copilot endpoint controls

- **Origin allow-list:** `POST /api/copilot` requires an `Origin` in `COPILOT_ALLOWED_ORIGINS` (exact match, not `*`); otherwise `403`.
- **Payload validation/normalisation:** allow-listed fields and types; unknown properties dropped. Body limit 16 KB; question ≤500 chars; ≤40 facts; ≤20 sources; response sliced to 4000 chars.
- **Privacy boundary:** no raw bank statements, spreadsheets, customer contact details, account numbers, receipt images, files or credentials are ever sent to the model.
- **Rate limiting:** best-effort per-IP in-memory (20 / 10 min). Resets on cold start; **not** a substitute for authenticated distributed limiting — add when auth exists.
- **Timeouts:** 20 s provider timeout.
- **Error handling:** sanitised messages with a `requestId`; provider details and credentials are never returned.
- **Read-only:** the AI cannot create/edit/delete/verify/approve records; model output cannot mutate data.

## 3. Input handling & files

- Imports accept `.xlsx/.xls/.csv` up to 10 MB, magic-byte checked, formulas and VBA/macros rejected, no formula evaluation.
- CSV/Excel parsing uses `xlsx@0.18.5`, which has a **high-severity advisory** (prototype pollution + ReDoS) with **no available fix** — restrict accepting files from untrusted public users until mitigated.
- Validation runs on every IndexedDB read/write via Zod (`sharedDataSchema`).

## 4. Data storage & permissions

- **Current:** all business data lives in the browser's IndexedDB (`karobar-iq`). It is device/browser-local and not synchronised or backed up to the cloud. Clearing browser data loses it.
- **No accounts, roles, workspaces, or row-level isolation** exist yet. Do not expose this as a shared multi-user product until authentication, workspace isolation, cloud storage and backups are implemented and tested.
- Backups are explicit, versioned, Zod-validated JSON (manual export/restore).

## 5. Spreadsheet export safety (when exports are added)

- All CSV/XLSX exports must neutralise formula-injection payloads (values starting with `=`, `+`, `-`, `@`, tab or CR) before writing cells, and must never modify source records. _(Exports beyond the JSON backup are not implemented yet.)_

## 6. Audit and traceability

- An audit trail of financial changes (previous value → new value → actor → reason → timestamp → entity) is **not yet implemented**; only partial evidence exists via `stockMovements`, `importBatches` and `reconciliationIssues`.

## 7. Honest verification limits

- The Copilot verification workflow (when added) confirms information was reviewed against application rules — it cannot prove a real-world document is authentic.
- A passing Copilot health check does not prove a full conversation works; a real question must be tested.
