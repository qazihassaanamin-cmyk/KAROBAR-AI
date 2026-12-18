# KAROBAR IQ

**Understand your business. Control your money. Predict your future.**

KAROBAR IQ is a financial intelligence and business management platform concept for Pakistani small businesses. It connects sales, stock, courier settlements, bank credits, expenses, cash planning, product profitability, and (for exporters) FX records using one shared business record.

The first demonstration is **Ahsan Clothing Store**, a fictional Pakistani online COD clothing seller. All sample records are fictional. The prototype is built in ten approved phases; do not begin a later phase until the current phase is tested and approved by both teammates.

## Important limitations

This is not a bank, payment gateway, real courier/bank integration, lending or loan-approval platform, official credit-rating agency, tax-filing system, official ePRC issuer, or replacement for an accountant. The hackathon workflow is manual/spreadsheet-based. Phases 2–9 are implemented locally, including shared IndexedDB data, sales/inventory, imports/reconciliation, cash-flow planning, profitability analysis, an explainable readiness index, FXTRACE, the Command Centre and an optional server-backed explanation feature. Browser storage does not synchronize between devices.

## Tech stack

Currently installed: React, TypeScript, Vite, Tailwind CSS, React Router, Lucide React, IndexedDB through `idb`, Zod, PapaParse, SheetJS Community Edition, Vitest, `dotenv` for the local server environment and `concurrently` for the development app/API processes. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Sales and inventory

The Dashboard and Sales & Inventory route are active. Products, customers, orders and invoices can be created and edited in the browser and saved to the shared IndexedDB data model. Stock reservation, dispatch, cancellation release, sellable returns and damaged returns follow source-keyed stock movements. Invoice creation does not change stock or mark an invoice paid; payments are recorded separately. Browser print/save as PDF uses the invoice print window.

## Settlement Detective

Settlement Detective reads CSV and Excel imports through one shared preview workflow. It shows standard templates, mapping, accepted/rejected/duplicate rows, source provenance, demo and imported reconciliation records, and manual bank allocations. Uploaded financial files remain in the browser and are not sent to AI.

## Cash Flow Radar

Cash Flow Radar builds a daily 30-day forecast from the Ahsan Clothing Store snapshot, identifies actual opening cash versus expected obligations and estimated scenario costs, compares the normal and changed scenarios, and warns when projected cash falls below PKR 25,000 or below zero. Scenario edits are temporary and do not overwrite saved records. Forecasts are planning estimates, not live bank balances or guarantees.

Automated tests cover business rules and shared records across the implemented phases. The Phase 10 QA record in [docs/TEST_PLAN.md](docs/TEST_PLAN.md) distinguishes checks actually completed from items still requiring a deployment or manual print review.

## Profitability Lab

Profitability Lab calculates product contribution, weighted sales-mix economics, break-even, target-profit units and margin of safety from shared product costs and fixed-expense records. Users can simulate product selection, prices, discounts, variable costs including explicit payment-fee assumptions, mix, monthly expenses, target profit and planned volume, then compare results with the Ahsan baseline. Fee and discount assumptions default to zero; do not enter a fee twice if already included in another variable-cost field. What-if edits are not saved as business records; results are planning illustrations, not accounting statements. The page shows exact 90-unit break-even and 160-unit target mix examples.

## Karobar Score

Karobar Score presents a record-based Business Readiness Index from settlement reconciliation, cash reserve strength, profitability, receivables health and financial record completeness. Missing categories remain unavailable and their weights are redistributed across valid categories; at least three categories are required to show an index. Every component shows its rules, evidence and practical next steps. It is not an official credit score or an eligibility prediction.

## FXTRACE

FXTRACE lets users manually create, review, edit and remove foreign invoice records using shared IndexedDB data. It supports USD, EUR, GBP and AED invoices, same-currency provider fees, optional payout and PKR bank-credit details, a user-entered benchmark, references, notes and manual ePRC status tracking. It calculates net payout, realized rate, benchmark value and benchmark-minus-actual difference with cents/paisa rounding. Missing bank credit leaves the realized rate and difference unavailable rather than showing zero. It does not connect to a bank, provider or regulator; documentation references are not issued ePRCs.

## Command Centre and Business Copilot

The home Dashboard includes the Command Centre, which derives settlement, forecast, profitability, readiness, dispatched-order, stock and FXTRACE summaries from the shared records. It links each summary to its source module and refreshes after shared snapshot writes and when the page regains focus. It does not store duplicate dashboard figures or generate charts.

Business Copilot is optional and runs on **Groq**. It is a read-only assistant: the user can ask a free-text question or ask for an explanation of a summary. The frontend calculates the figures itself (domain functions), builds a minimal anonymised summary, and sends the question plus that summary to `/api/copilot`; the server validates the payload and forwards it to Groq. Output is labelled AI-generated and cannot change records. No raw files, bank statements, customer contact details or documents are sent. The frontend and all non-AI features work without Copilot configuration.

## Setup

Requirements: Node.js LTS and Git. Clone the repository, open the project folder, and install packages:

```sh
npm install
npm run dev
```

For local Copilot, create the ignored `.env.local` from the template (`if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }` in PowerShell), then set `GROQ_API_KEY` (server-side only) and `GROQ_MODEL` (for example `openai/gpt-oss-120b`). Never use a `VITE_` variable for a secret. All other application features work even if the key is blank.

`npm run dev` starts Vite and the local API server together. Open the Vite address (normally `http://localhost:5173`) and keep the terminal running. To enable Copilot on Vercel, add `GROQ_API_KEY`, `GROQ_MODEL` and `COPILOT_ALLOWED_ORIGINS` (the exact deployed app origin) as server-only environment variables. Do not put the key in frontend code or expose it through `VITE_` variables. Copilot requests are sent to the configured provider only when a user asks a question or requests an explanation. This prototype has no user sign-in; use deployment access controls before exposing the endpoint publicly.

## Vercel deployment preparation

The root [vercel.json](vercel.json) sets `npm run build`, the Vite output directory `dist`, and a single-page-app fallback to `index.html`. The `/api/copilot` handler is a separate Vercel Function at `api/copilot.js`; Vercel gives project files and functions precedence over rewrite rules. Confirm both a deep-linked app route and `GET /api/copilot` in a Vercel preview before promoting a deployment.

The application works without AI configuration. To enable the optional Copilot, set `GROQ_API_KEY`, `GROQ_MODEL` (for example `openai/gpt-oss-120b`) and `COPILOT_ALLOWED_ORIGINS` (the exact deployed origin) as server-side Vercel environment variables. Redeploy after changing environment variables. Never use `VITE_` for secrets. `GET /api/copilot` reports a health object (`available`, `provider`, `keyConfigured`, `modelConfigured`, `originAllowListConfigured`) without ever returning the key. This prototype has no user sign-in, and Copilot's per-process rate limit is best-effort, so enable deployment access controls before making the endpoint public. No Vercel deployment has been performed from this workspace.

The current production dependency audit reports one high-severity advisory for `xlsx` (prototype pollution and regular-expression denial of service) and reports no available fix. Review the spreadsheet parsing risk and restrict access before accepting files from untrusted public users.

## Checks

```sh
npm run lint
npm run build
npm run test
```

The test command runs the Vitest suite and five Node API checks. Follow [docs/TEST_PLAN.md](docs/TEST_PLAN.md) for phase-specific coverage and the current Phase 10 QA record, including the unresolved spreadsheet dependency advisory and checks that have not been verified.

## Team collaboration

Two beginners work as Driver and Checker. One person edits the shared project at a time. Before taking over, fetch/pull the latest commit. Test and approve before commit/push; do not force-push. See [docs/PHASE_PLAN.md](docs/PHASE_PLAN.md) and Part 4 of the project documentation.

## Permanent project documentation

- [Product specification](docs/PRODUCT_SPEC.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data dictionary and fixed demo values](docs/DATA_DICTIONARY.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Design research](docs/DESIGN_RESEARCH.md)
- [AI rules](docs/AI_RULES.md)
- [Test plan](docs/TEST_PLAN.md)
- [Import formats](docs/IMPORT_FORMATS.md)
- [Ten-phase plan](docs/PHASE_PLAN.md)
- [Kilo Code workflow and phase prompts](docs/KILO_CODE_WORKFLOW.md)
- [Changelog](docs/CHANGELOG.md)

The documentation covers the product brief, demonstration data, collaboration and GitHub workflow, and phase-by-phase Kilo Code instructions. This repository is developed sequentially; only use the prompt for the active phase.
