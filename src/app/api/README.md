# src/app/api — API routes (backend)

The API lives under `v1/`. Each `route.ts` only connects an address to a handler in `src/backend/api`
through `nextRoute` (`src/backend/next`). Pages and routes never import `backend/db` directly.

Every signed-in endpoint checks the request origin, the session, the person's role in the organization and
the input before doing anything. Better Auth handles `v1/auth/*`.

The full list is in the backend status (`docs/backend/`, kept on the owner's computer, not in Git).
