# Release hardening

- Older orders without a channel are shown as COD only if the payment method is COD; otherwise the channel is Not set. No historic order is changed. Dashboard, Analytics, sales filters and exports share the same resolver.
- First launch offers an empty business, demo, or tutorial. The tutorial needs no AI and can be opened again. A demo can be replaced by a blank business only after confirmation; a real business cannot be silently replaced through this action.
- Sales and profit chart uses labeled axes and matching colors; channel/category and analytics breakdowns have circular visualizations, with negative values excluded and explicitly noted.
- Check records is read-only: it checks record links, stock constraints, allocation limits and currency consistency. A review alert is not proof of financial error. It neither posts accounting entries nor certifies bank balances.
- Customer outreach uses existing recorded buyer history. Users may filter buyers, draft and copy messages or export lists; no messages are automatically sent.
- Sales mutations run within one IndexedDB transaction and reports read a consistent transaction snapshot. This reduces lost updates between simultaneous local writes.
- Routes load on demand; the core bundle no longer includes every full page.

## Verification

Run `npm run lint`, `npm run build`, `npm test`. Browser scripts are in `scripts/`; the release-hardening smoke script creates isolated local test records and verifies imports, downloads, PDF generation, legacy analytics, tutorial and demo-to-empty transition.

## Boundaries

This remains a browser-local app, not a certified accounting ledger or multi-user cloud product. Live AI requires a configured provider; transport and error handling have automated tests. Physical printers, bank connectivity, production provider credentials and independently audited accounting have not been certified. Existing SheetJS 0.18.5 dependency security limitations remain; only import trusted spreadsheets until the library is upgraded.
