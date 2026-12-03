# Rankvora Plus

Next.js (App Router) + React + TypeScript + Tailwind CSS 4, deployed to Cloudflare Workers with OpenNext.
The screens are a demo: demo data and simulated actions, with changes saved in the browser. A backend
(`src/backend`, Cloudflare D1) is being built and the screens do not use it yet. It has not been compiled
or tested, and no real database exists.

**Do not merge backend work into `main`** until real databases exist and the live demo has its own branch:
`wrangler.jsonc` holds a placeholder database id, so a deploy would fail.

## Requirements

- Node.js 24+ (Node 26 LTS recommended, see `.nvmrc`)
- npm

## Run locally

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

## Scripts

| Script                | What it does                                 |
| --------------------- | -------------------------------------------- |
| `npm run dev`         | Start the dev server                         |
| `npm run build`       | Production build                             |
| `npm start`           | Run the production build                     |
| `npm run lint`        | Lint with ESLint                             |
| `npm run typecheck`   | Type check the web app and the Jobs Worker   |
| `npm run format`      | Format with Prettier                         |
| `npm test`            | Run the tests                                |
| `npm run preview`     | Build for Cloudflare and run it locally      |
| `npm run deploy`      | Build for Cloudflare and deploy the Worker   |
| `npm run upload`      | Upload a new Worker version without deploying |

## Deploy to Cloudflare Workers

The app runs on Cloudflare **Workers** through the OpenNext adapter
(`@opennextjs/cloudflare`); Cloudflare Pages is not supported by the adapter.
Config lives in `wrangler.jsonc` (Worker name `rankvora-plus`) and
`open-next.config.ts`.

Cache Components are switched off for the Cloudflare build only (see
`next.config.ts`) because the adapter still has open bugs with them. Local
`npm run dev` and `npm run build` keep them on.

**Git-connected deploy (Workers Builds):** in the Cloudflare dashboard go to
Workers & Pages, Create, import the GitHub repository, and use:

| Setting        | Value                                 |
| -------------- | ------------------------------------- |
| Build command  | `npx opennextjs-cloudflare build`     |
| Deploy command | `npx opennextjs-cloudflare deploy`    |
| Preview command | `npx opennextjs-cloudflare upload`   |

The Worker name in the dashboard must be `rankvora-plus` (the `name` in
`wrangler.jsonc`). Workers Builds sets `WORKERS_CI=1`, which selects the
Cloudflare build. If the build image cannot provide the Node version in
`.nvmrc`, set the build variable `NODE_VERSION` to `24`.

**From your machine:** run `npx wrangler login` once, then `npm run deploy`.

## Project structure

Frontend and backend live in this one project, in separate folders.

```
src/
  app/              pages and routes (Next.js needs this folder here); app/api/ is for backend API routes
  frontend/         everything the screens use
    components/     shell, shared UI and charts
    features/       one folder per module: audit, fixes, monitoring, comparison, prompts, reports, settings, ...
    services/       read demo data for the pages
    demo/           demo records (consistent ids across modules)
    demo-state/     browser-side state for simulated actions
    lib/  types/    helpers and shared types
  backend/          private backend code (API, rules, database); not used by the screens yet
  shared/           used by both sides
    domain/         rules
    contracts/      data shapes
workers/jobs/       second Worker for background work (placeholder, not deployed)
migrations/         database setup (not applied to any real database yet)
tests/              tests that sit outside src
docs/frontend/      design system, screen inventory, feature ownership
public/             static files and cache headers
```

`src/` holds only `app`, `backend`, `frontend` and `shared`; a test checks this. `npm run lint` fails on
imports that cross the line between frontend, shared code and backend.

The screens are frontend only for now: demo data, simulated actions, no real AI provider, CMS or scheduler calls. Website
routes live under `/stores/[storeId]` and are shown to people as "Website". See
[docs/frontend/feature-ownership.md](docs/frontend/feature-ownership.md) for which screen owns which feature.
