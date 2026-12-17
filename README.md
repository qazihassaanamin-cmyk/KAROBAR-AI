# KAROBAR IQ

**Understand your business. Control your money. Predict your future.**

KAROBAR IQ is a financial intelligence and business management platform concept for Pakistani small businesses. It connects sales, stock, courier settlements, bank credits, expenses, cash planning, product profitability, and (for exporters) FX records using one shared business record.

The first demonstration is **Ahsan Clothing Store**, a fictional Pakistani online COD clothing seller. All sample records are fictional. The prototype is built in ten approved phases; do not begin a later phase until the current phase is tested and approved by both teammates.

## Important limitations

This is not a bank, payment gateway, real courier/bank integration, lending or loan-approval platform, official credit-rating agency, tax-filing system, official ePRC issuer, or replacement for an accountant. The hackathon workflow is manual/spreadsheet-based. The current Phase 1 preview does not implement financial calculations, imports, persistence, or integrations. Future local browser storage will not automatically sync between devices.

## Tech stack

Currently installed: React, TypeScript, Vite, Tailwind CSS, React Router, and Lucide React. Planned for later phases: IndexedDB, SheetJS Community Edition, PapaParse, Zod, Recharts, Vitest, GitHub collaboration, and Vercel deployment. Dependencies are introduced only when needed. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Current Phase 1 interface

The app has a Dashboard route and routes for Settlement Detective, Cash Flow Radar, Karobar Score, FXTRACE, Profitability Lab, and Sales & Inventory. The Dashboard shows an honest empty state; module pages describe intended scope and phase only. Navigation is responsive. No calculations, financial figures, persistence, import, AI, or bank/courier integrations are implemented.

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
```

Automated test scripts will be added when test infrastructure is introduced. Do not claim tests passed unless they were run. Follow [docs/TEST_PLAN.md](docs/TEST_PLAN.md) for phase-specific manual and automated acceptance.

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
