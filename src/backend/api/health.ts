import "server-only";

/**
 * Public readiness check for the backend. Reports only whether each part is configured, never values
 * or error messages. 200 when sign-up can work end to end, otherwise 503.
 */
import type { Deps } from "@/backend/core/env";
import { createMailer } from "@/backend/mail/mailer";

export async function backendHealth(deps: Deps): Promise<Response> {
  let migrations = false;
  let referenceData = false;
  try {
    // One table from each area; the triggers prove the guard migration ran.
    await deps.d1.prepare("select 1 from organizations limit 1").first();
    await deps.d1.prepare("select 1 from website_domains limit 1").first();
    await deps.d1.prepare("select 1 from prompts limit 1").first();
    const triggers = await deps.d1
      .prepare("select count(*) as found from sqlite_master where type = 'trigger' and name in ('organization_members_last_owner_update', 'prompt_versions_no_update')")
      .first<{ found: number }>();
    migrations = triggers?.found === 2;
    // New organizations need a plan to copy their limits from.
    const reference = await deps.d1
      .prepare("select (select count(*) from plans) as plans, (select count(*) from ai_channels) as channels")
      .first<{ plans: number; channels: number }>();
    referenceData = (reference?.plans ?? 0) > 0 && (reference?.channels ?? 0) > 0;
  } catch {
    migrations = false;
  }
  const mailer = createMailer(deps.env);
  const checks = {
    database: true,
    migrations,
    referenceData,
    authSecret: deps.env.authSecret !== null,
    appUrl: deps.env.appUrl !== null,
    email: mailer.configured,
  };
  const ready = Object.values(checks).every(Boolean);
  return Response.json({ status: ready ? "ok" : "not_ready", checks }, { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
