# KAROBAR IQ

**Understand your business. Control your money. Predict your future.**

KAROBAR IQ is a financial intelligence and business management platform concept for Pakistani small businesses. It connects sales, stock, courier settlements, bank credits, expenses, cash planning, product profitability, and (for exporters) FX records using one shared business record.

The first demonstration is **Ahsan Clothing Store**, a fictional Pakistani online COD clothing seller. All sample records are fictional. The prototype is built in ten approved phases; do not begin a later phase until the current phase is tested and approved by both teammates.

## Important limitations

This is not a bank, payment gateway, real courier/bank integration, lending or loan-approval platform, official credit-rating agency, tax-filing system, official ePRC issuer, or replacement for an accountant. The hackathon workflow is manual/spreadsheet-based. Phases 2–7 are implemented locally, including shared IndexedDB data, sales/inventory, imports/reconciliation, cash-flow planning, profitability analysis and an explainable readiness index. Later modules, AI and integrations remain planned. Browser storage does not synchronize between devices.

## Tech stack

Currently installed: React, TypeScript, Vite, Tailwind CSS, React Router, Lucide React, IndexedDB through `idb`, Zod, PapaParse, SheetJS Community Edition and Vitest. GitHub collaboration and Vercel deployment remain project processes. Dependencies are introduced only when needed. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Current Phase 3 interface

The Dashboard and Sales & Inventory route are active. Products, customers, orders and invoices can be created and edited in the browser and saved to the shared IndexedDB data model. Stock reservation, dispatch, cancellation release, sellable returns and damaged returns follow source-keyed stock movements. Invoice creation does not change stock or mark an invoice paid; payments are recorded separately. Browser print/save as PDF uses the invoice print window.

## Current Phase 4 interface

Settlement Detective reads CSV and Excel imports through one shared preview workflow. It shows standard templates, mapping, accepted/rejected/duplicate rows, source provenance, demo and imported reconciliation records, and manual bank allocations. Uploaded financial files remain in the browser and are not sent to AI.

## Current Phase 5 interface

Cash Flow Radar builds a daily 30-day forecast from the Ahsan Clothing Store snapshot, identifies actual opening cash versus expected obligations and estimated scenario costs, compares the normal and changed scenarios, and warns when projected cash falls below PKR 25,000 or below zero. Scenario edits are temporary and do not overwrite saved records. Forecasts are planning estimates, not live bank balances or guarantees.

Vitest includes automated checks across Phases 2–7. Browser CSV/XLSX/XLS selection, worksheet/header controls, scenario interactions and responsive layouts still require manual review.

## Current Phase 6 interface

Profitability Lab calculates product contribution, weighted sales-mix economics, break-even, target-profit units and margin of safety from shared product costs and fixed-expense records. Users can simulate product selection, prices, discounts, variable costs including explicit payment-fee assumptions, mix, monthly expenses, target profit and planned volume, then compare results with the Ahsan baseline. Fee and discount assumptions default to zero; do not enter a fee twice if already included in another variable-cost field. What-if edits are not saved as business records; results are planning illustrations, not accounting statements. The page shows exact 90-unit break-even and 160-unit target mix examples.

## Current Phase 7 interface

Karobar Score presents a record-based Business Readiness Index from settlement reconciliation, cash reserve strength, profitability, receivables health and financial record completeness. Missing categories remain unavailable and their weights are redistributed across valid categories; at least three categories are required to show an index. Every component shows its rules, evidence and practical next steps. It is not an official credit score or an eligibility prediction.

## Setup

Requirements: Node.js LTS and Git. Clone the repository, open the project folder, and install packages:

```sh
npm install
npm run dev
```

Open the exact local address printed by Vite (normally `http://localhost:5173`). Keep the terminal running while using the preview; Vite hot reloads saved changes. Stop the server with Ctrl+C.

## Checks

```sh
npm run lint
npm run build
npm run test
```

Vitest currently includes 57 automated checks across Phases 2–7. Browser refresh, confirmation, restore, file preview, scenario interaction and responsive behavior still require manual review. Follow [docs/TEST_PLAN.md](docs/TEST_PLAN.md) for phase-specific manual and automated acceptance.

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
