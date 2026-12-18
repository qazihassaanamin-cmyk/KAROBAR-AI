# AI Coding and Business AI Rules

## Coding assistant rules

1. Work sequentially. Inspect current files and propose a plan before edits; implement only the approved phase.
2. Do not start the next phase before both users test and approve the current one.
3. Preserve working features and project structure. Never rebuild from scratch or delete files without a clear approved reason.
4. Do not add future-phase features early. Clearly identify deferred/placeholder UI; never make inert controls look functional.
5. Use deterministic data; no random dashboard numbers, fake charts, fake testimonials, or fabricated integrations.
6. Run checks that exist and state exactly what ran and passed/failed. Never claim tests or mobile checks that were not performed.
7. Ask before a major assumption, destructive action, or unclear dependency. Explain packages when purpose is not obvious.
8. Keep documentation updated with changes; do not leave known failures hidden.
9. Never put secret API keys in frontend code or `VITE_` variables. Keep credentials in ignored local environment files or server-only deployment settings; never commit them.
10. Keep the app runnable at every phase and test the live preview.

## Product AI rules

- Domain code, not a language model, is the source of truth for money and financial calculations.
- AI is optional and the rest of the app works when it is unavailable.
- Explain only supplied, verified calculations. If evidence is insufficient, say so and identify missing records.
- Never invent transactions, courier reports, official documents, tax facts, credit decisions, or eligibility.
- Do not present Karobar Score as a credit score or loan outcome.
- Send only the minimum necessary summarized/anonymized context. Do not send raw statements, spreadsheets, private customer details, or credentials.
- Send a summary to an external provider only after the user explicitly asks a question or requests an explanation. Use a server-side endpoint with a strict field allowlist, bounded request/response sizes, origin checks, and rate limits. The provider is Groq (`GROQ_API_KEY`, `GROQ_MODEL`); the model id is supplied from the server environment, never guessed or hardcoded.
- Tell users that selected aggregate figures are sent to the configured provider and label all returned explanations as AI-generated. If the endpoint/provider is unavailable, state that clearly and keep the rest of the app working.
- AI output cannot silently create or modify financial records or allocations.
- Never send the API credential itself as prompt content; it is used only by the server as provider authentication and is never returned to the browser or logged.
- Label estimates and uncertainty and direct users to qualified professionals where appropriate.
