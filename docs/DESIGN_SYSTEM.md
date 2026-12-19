# Design System

## Product character

KAROBAR IQ should feel like calm, capable financial software for small business owners: clear, trustworthy, practical, and understandable without finance training. Use a restrained light foundation, deep ink text, muted neutral surfaces, and limited green/amber/red semantic accents. Do not imitate any reference product's branding or exact screens.

## Layout and hierarchy

- Desktop: persistent compact sidebar/navigation and readable main content; avoid oversized empty hero regions.
- Tablet/mobile: collapse navigation into an accessible menu or compact horizontal pattern; content reflows instead of shrinking.
- Use consistent page title, short context, primary action, and relevant status/provenance.
- Prefer tables for records and comparisons, with responsive scroll or a deliberate stacked mobile alternative.
- Use charts only when sourced from actual shared data and necessary to explain trends; label expected/projection clearly.
- Do not use repeated generic KPI cards as the only information architecture.

## Type, spacing, and money

Use system sans-serif fonts with clear heading/body contrast. Use a consistent spacing scale (4/8px base), generous but purposeful whitespace, readable line lengths, and visible focus. Use tabular numerals for amounts where available. Always show currency; format PKR plainly and consistently. Never rely on color alone for meaning.

## Components and states

Buttons have clear labels, hover/focus/disabled states and real actions. Forms have labels, validation, helpful error text and save/submit feedback. Tables have headings and empty/loading/error states. Dialogs remain within the viewport and support keyboard use. Status labels distinguish actual, imported, estimated, projected, and demo data. Avoid fake charts, testimonials, decorative metrics, pointless motion, excessive gradients/glass/glow, and tiny text.

## Responsive acceptance widths

Check 320, 360, 390, 430, 768, 1024, and 1440 CSS pixels. Prevent horizontal page overflow, clipped actions, unusable tables/forms, off-screen dialogs, and inaccessible invoice print layouts. At narrow widths, stack fields, allow purposeful table scroll, or show cards with complete key fields.

## Accessibility baseline

Semantic landmarks, logical heading order, keyboard-operable controls, visible focus, sufficient contrast, descriptive accessible names, reduced-motion respect, and non-color status cues. Test basic keyboard navigation and browser zoom.

## Phase 1 preview note

The Phase 1 app shell has Dashboard and six navigable module routes. Dashboard is an honest empty state; module pages describe intended scope and target phase. They are not functioning financial modules and must not imply that demo calculations, imports, storage, or integrations already exist.


## UI/UX transformation (December 2026)

- Brand: navy sidebar (#111827), blue action/selection (#2563EB), neutral canvas (#F5F7FA), white surfaces. Green/red/amber remain semantic.
- Navigation groups: Overview, Shop Operations, Financial Management, Business Intelligence, Records & Tools. Desktop sidebar is collapsible; mobile uses existing drawer.
- Use the workflow-nav pattern for focused sections. Hide inactive panels without unmounting form state where applicable. Number sequential steps; use named views for independent dashboard content.
- Checkout puts cart and payment first on desktop, product search first on mobile; only long cart items and tender lists have bounded scrolling. Keep posting controls reachable. Display PKR amounts, retaining minor units internally.
- Use compact, responsive two-column master/detail layouts for exports, documents and Khata when room permits. Let wide tables scroll internally rather than creating body overflow.
- Ask KAROBAR is available from the header instead of floating over page actions.
- Retain existing shared record semantics, safety checks and local-storage notices. No new cloud synchronization or official credit scoring is implied.
