import "server-only";

/** The help form: stored, then emailed to the operator. Limited per account to stop abuse. */
import { z } from "zod";

import { SUPPORT_MESSAGES_PER_HOUR } from "@/shared/domain/limits";
import { prepare, raw } from "@/backend/db/atomic";
import { SUPPORT_TOPICS } from "@/backend/db/schema";
import { ApiError } from "@/backend/http/errors";
import type { ApiContext } from "@/backend/http/handler";
import { newId } from "@/backend/core/ids";
import { boundedText, displayName, email } from "@/backend/core/validation";
import { notifyOperator } from "@/backend/mail/operator";
import { supportRequestMail } from "@/backend/mail/templates";

export const supportRequestSchema = z.strictObject({
  name: displayName("Name"),
  email,
  topic: z.enum(SUPPORT_TOPICS, { error: "Choose a topic." }),
  message: boundedText("Message", 10, 4000, "multiple"),
});

export async function createSupportRequest(context: ApiContext, input: z.output<typeof supportRequestSchema>) {
  const id = newId("sup");
  const since = context.now.getTime() - 60 * 60 * 1000;
  const result = await prepare(
    context.d1,
    raw(
      `insert into support_requests (id, user_id, name, email, topic, message, status, created_at)
       select ?, ?, ?, ?, ?, ?, 'open', ?
        where (select count(*) from support_requests where user_id = ? and created_at > ?) < ?`,
      id,
      context.user.id,
      input.name,
      input.email,
      input.topic,
      input.message,
      context.now,
      context.user.id,
      since,
      SUPPORT_MESSAGES_PER_HOUR,
    ),
  ).run();
  if (result.meta.changes === 0) throw new ApiError(429, "rate_limited", "You sent several messages in the last hour. Try again later.");
  context.commit();
  await notifyOperator(context, (to) => supportRequestMail({ to, reference: id, name: input.name, email: input.email, topic: input.topic, message: input.message }));
  return { id, status: "open" as const };
}
