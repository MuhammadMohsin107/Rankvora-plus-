# src/shared/domain — shared rules

Pure rules used by both the frontend and the backend:

| Folder | Rules |
|---|---|
| `prompts/` | Prompt wording: Urdu- and Arabic-safe duplicate keys, similarity, brand mentions |
| `text/` | CSV reading |
| `websites/` | Domain name rules |
| `billing/` | The usage meter |
| `limits.ts` | Product limits |

The screens still use their own older prompt rules (`src/frontend/features/prompts/text.ts`) until they are
connected to the backend.

Rules (`npm run lint` checks the import rules):

- No React, Next.js, database, backend or frontend imports.
- Never add secrets: this code can reach the browser.
