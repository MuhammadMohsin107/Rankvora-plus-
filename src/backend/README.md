# src/backend — backend code

The API behind the app: accounts and login, organizations and teams, websites and domain checks, brand
details, competitors, products, the prompt library, AI channels, billing (requests only, no payments) and
support messages. The screens do **not** use it yet: they still run on demo data.

**Not compiled or tested yet.** Parts of it were ported from an earlier backend that was live-tested; it
has been changed since.

| Folder | What is in it |
|---|---|
| `api/` | Endpoint handlers used by `src/app/api/v1` |
| `modules/` | Business rules, one folder per feature |
| `db/` | Database tables (`schema/`), safe multi-step writes (`atomic.ts`) |
| `http/` | The request pipeline: origin check, session, input checks, repeat protection, errors |
| `auth/`, `tenancy/` | Login, and the checks that keep each customer's data separate |
| `core/`, `mail/`, `logs/` | Settings, IDs, email, activity and security history |
| `next/` | The only part that depends on Next.js and Cloudflare |

Also used by the Jobs Worker (`workers/jobs`). Rules (`npm run lint` checks the import rules):

- No imports from pages or frontend code (`src/app`, `src/frontend`).
- Only `backend/next` may import Next.js. Other backend code must not import `backend/next`, because Jobs has no Next.js.
- Start each backend file with `import "server-only";` (not the table files in `db/schema`, which the database
  tool loads outside a server build). Jobs and the tests replace it with an empty file.

Database changes: edit `db/schema`, then run `npm run db:generate`. Rules that the tool cannot express live
in `migrations/0001_guards.sql`.

Planned layout and what is left to build: the backend plan and status (`docs/backend/`, kept on the owner's
computer, not in Git).
