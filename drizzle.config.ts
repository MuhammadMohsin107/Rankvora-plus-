import { defineConfig } from "drizzle-kit";

/**
 * Cloudflare D1 migrations. `drizzle-kit generate` writes plain SQL files into ./migrations, the folder
 * wrangler reads (`migrations_dir` in wrangler.jsonc). They are applied with
 * `wrangler d1 migrations apply`, not drizzle-kit migrate, so no credentials are needed here.
 */
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/backend/db/schema/index.ts",
  out: "./migrations",
});
