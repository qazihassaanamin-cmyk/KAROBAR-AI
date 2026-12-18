# KAROBAR IQ — UX Redesign Specification

**Purpose:** Define and verify a calm, legible, shop-first retail-finance interface while preserving every working route and domain calculation. The current source already includes substantial design-system and shell work; this is not a claim that all UX acceptance checks pass.

---

## 1. Baseline defects and current implementation status

Source inspection of `src/index.css`, `src/App.css`, `src/App.tsx` and `src/features/CommandCentre.tsx` confirms that the former Vite starter frame/purple theme has been replaced by a full-width light design system, readable base typography, reduced-motion/focus styles, persistent desktop navigation, responsive shell rules, and a Shop Overview with date/channel/product filters, KPI comparisons, trend chart, separate product rankings and operational summaries.

Remaining UX gaps: no location/category filters or category performance on the overview; not every summary has an exact record drill-through; POS customer and tender interactions have incomplete controls; and the full control/button inventory has not been manually reviewed. Browser testing at the required widths (320–1440 px), keyboard/accessibility checks and print preview remain **unverified**. Do not retain the old Vite CSS defects below as current findings unless a fresh source check confirms them.

---

## 2. Design Tokens & Visual System

- **Palette (Light Neutral Retail-Finance Canvas):**
  - Canvas background: `#f6f7f5` (calm off-white neutral)
  - Card / table surface: `#ffffff` with crisp `1px solid #e2e6e1` borders (minimal shadow)
  - Primary ink: `#16211c` (deep charcoal); secondary text: `#4c5a52`; muted metadata: `#66736b` (WCAG AA contrast ≥ 4.5:1)
  - Brand accent (single restrained accent): Deep Forest Teal (`#14533c` primary, `#0f3f2e` hover, `#eaf3ee` soft tint) — remove all `#aa3bff` purple tokens
  - Semantic status only: Positive `#166534` / `#ecfdf3`, Attention/Warning `#9a5b13` / `#fef7ec`, Error/Risk `#b42318` / `#fef2f2`
  - Explicitly disable accidental OS `prefers-color-scheme: dark` overrides until a full dark theme is built and verified.
- **Typography & Readability:**
  - Font family: `'Manrope'` / system sans for headings, `'DM Sans'` / system sans for body, `font-variant-numeric: tabular-nums` for all currency, quantities, percentages, and SKU counts.
  - Body text: `14px–16px` (`15px` default on desktop, line-height `1.5`)
  - Table cells: `13px–14px` with `1.45` line height and right-aligned money/numeric columns
  - Form labels: `13px–14px` medium weight (avoid all-caps tiny `8px` labels)
  - Secondary metadata: `12px` minimum for operational data
  - Page title (`h1`): `26px–30px`, left-aligned, tight header bar (no giant centered hero)
  - Section title (`h2`): `18px–20px`
  - KPI values: `24px–28px` tabular bold

---

## 3. Global Shell & Layout

- **Full-width responsive `#root`:** `width: 100%; max-width: none; text-align: left;` — main workspace container spans up to `1480px` with responsive padding (`16px` mobile, `24px–32px` desktop).
- **Persistent Left Navigation (Desktop ≥ 1024px):** Collapsible/drawer navigation on tablet/mobile (`< 1024px` / `< 768px` drawer with backdrop and keyboard `Esc` support).
  - Sections grouped logically: Overview (`/`), Shop Operations (POS, Orders & Sales, Products & SKUs, Purchases, Inventory), Customers & Analytics (Customers/Segments, Product Analytics), Finance & Operations (Settlements, Khata & Aging, Cash Flow, Profitability, FXTRACE, Documents, Karobar Score, Exports). *(Added incrementally across workstreams without broken dead links.)*
- **Consistent Top Bar:** Page title + workspace/location indicator + date/filter context + quick-action menu (`New Sale`, `Add Product`, `Create PO`, `Import Data`, `Ask KAROBAR`).

---

## 4. Shop Overview Screen (`/`)

Replaces the "Command Centre" naming while keeping workspace onboarding, sample workspace opt-in controls (clearly labelled and isolated), and backup/restore accessible:
1. **Header Controls:** Workspace/business name, location context, date-range selector (`Today`, `Yesterday`, `7 days`, `30 days`, `Month to date`, `Previous month`, `Custom`, plus `"All recorded"` fallback when records fall outside the default window), channel filter, category filter, compare-previous-period toggle, and quick actions.
2. **Row 1 — Core Business KPIs (max 6 focused cards):** Net Sales, Gross Profit (+ margin & cost-coverage indicator), Operating Profit / Contribution (calculation basis labelled), Orders & Units Sold, Average Order Value (AOV), Returns/Refunds. Every KPI links to its filtered source module.
3. **Charts (100% derived from saved records, never hardcoded):**
   - **Sales & Profit Trend:** Daily net sales vs. gross/contribution profit over selected range (interactive SVG with accessible tooltip + tabular fallback).
   - **Sales by Channel & Category Mix:** Breakdown across channels (`POS`, `WhatsApp/Instagram`, `Website/Marketplace`, `COD`, `Wholesale`) and product categories.
   - **Top Products (Separate Rankings):** Tabs/columns for Units Sold, Net Revenue, and Total Contribution (plus highest unit contribution callout).
   - **Stock Health Summary:** Total sellable stock value, low-stock count, stockout risk, and days-of-cover summary.
4. **Operational Attention Panels:** Low-stock/reorder items, courier settlement discrepancies & fee variance, receivables due/overdue & supplier payables, upcoming cash-flow obligations & buffer alerts, FX payouts awaiting bank credit, receipts needing review, and embedded **Ask KAROBAR** panel.
5. **Genuine Empty State:** New/empty workspaces show clear onboarding + zero fake charts or synthetic KPIs.

---

## 5. Tables, Forms & Responsive Standards

- **Tables:** Sticky headers on scroll, aligned numeric/currency columns, search/filter/sort controls, clear empty/no-results states, mobile-friendly horizontal scroll or stacked cards (`320px–430px`).
- **Forms & Drawers:** Logical field grouping, inline validation preserving user input, explicit save/cancel feedback, drawers/detail panels for complex records instead of oversized modals, and confirmation prompts for financially consequential or destructive actions.
- **Accessibility & Viewports:** WCAG 2.2 AA target (visible `:focus-visible`, ≥44px touch targets on mobile, `aria-label` on icon buttons, non-color status badges, `prefers-reduced-motion`). Required manual acceptance widths are **320, 360, 390, 430, 768, 1024, 1280, and 1440 px**; they have not yet been verified in a browser.
