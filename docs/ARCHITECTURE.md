# Architecture

## Current foundation (Phase 1)

React + TypeScript + Vite client application. React Router provides Dashboard and six module routes; Tailwind CSS is available alongside the small custom CSS layer, and Lucide React supplies interface icons. Phase 1 establishes documentation and a responsive navigation/page shell only. Module routes contain honest planned-scope states. No module calculations, persistence, real integrations, or backend are implied by this preview.

## Target architecture by phase

- `src/app/`: app shell, navigation, global routes when added.
- `src/components/`: reusable interface primitives.
- `src/features/`: feature screens and UI-specific logic.
- `src/data/`: fixed demonstration seed records (introduced Phase 2).
- `src/domain/`: pure business rules and calculation functions.
- `src/services/`: IndexedDB, import/export, and browser adapters.
- `src/types/`: shared domain types.
- `src/utils/`: formatting and generic helpers.
- `src/tests/`: cross-feature tests.
- `docs/`: product and engineering decisions.

Folder names are a guide, not a reason to create empty scaffolding. Keep business calculations pure and testable, independent of React rendering and browser storage.

## Shared data flow

The business record is the common source for products, customers, orders, stock movements, invoices, courier settlement lines, bank transactions, allocations, receivables, expenses, FX records, and settings. Sales/orders inform inventory, settlement reconciliation, cash projections, and profitability. Courier files and bank CSVs are imported as source records, validated, reviewed, and only then committed. Manual allocations explicitly connect many-to-many settlement records. The Command Centre and score consume calculated summaries rather than maintaining duplicate financial facts.

## Data persistence

Target is local-first IndexedDB for business records. LocalStorage is limited to preferences such as display choices. Import/export and backup/restore must be explicit, validate schema/version, and avoid silently overwriting records. Browser storage is device-local and does not synchronize between people or devices. Phase 2 will define and implement storage and fixed demo seeding.

## Financial representation

Use integer minor units where practical with an explicit ISO-like currency code per amount. Conversion requires a stored explicit rate, source/benchmark label and date. Dates are stored/handled consistently and displayed in the user's locale without changing the financial date. Expected/projection records remain distinct from actual received transactions. Calculations live in domain functions and are covered by deterministic unit tests.

## Import pipeline (future Phase 4)

Select file → parse CSV/XLSX → validate headers/types/currency/date → preview normalized rows and errors → user confirms → persist source records → reconcile manually/with conservative matching suggestions. Never make irreversible automatic allocations. Keep original source references and duplicate detection metadata.

## AI boundary (optional Phase 9)

A provider adapter may be added behind a service boundary. It receives only the minimum aggregated, anonymized context needed for a user question. Verified domain outputs are passed in; model output never writes financial truth or executes transactions. Core app behavior is independent of provider availability; no API secrets in browser code.

## Quality boundaries

Feature UI does not own calculations. Services handle persistence and parsing; domain functions handle financial rules. UI labels provenance and uncertainty. All buttons and forms must have meaningful behavior; deferred modules must be clearly marked rather than represented as working features.
