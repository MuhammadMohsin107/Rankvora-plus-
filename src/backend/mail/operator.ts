import "server-only";

/**
 * Emails to the operator (SUPPORT_EMAIL). The record is always saved first; if no operator address or
 * email provider is set, or sending fails, the record stays and the failure is logged.
 */
import type { ApiContext } from "@/backend/http/handler";
import { describeError, log } from "@/backend/core/logger";
import type { Mail } from "@/backend/mail/mailer";

export async function notifyOperator(context: ApiContext, build: (to: string) => Mail): Promise<void> {
  const to = context.deps.env.supportEmail;
  if (!to || !context.mailer.configured) {
    log("warn", "operator.not_notified", { requestId: context.requestId, reason: to ? "email_not_configured" : "no_support_address" });
    return;
  }
  const task = context.mailer.send(build(to)).catch((error) => log("error", "operator.notify_failed", { requestId: context.requestId, error: describeError(error) }));
  if (context.deps.waitUntil) context.deps.waitUntil(task);
  else await task;
}
