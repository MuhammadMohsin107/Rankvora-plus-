import "server-only";

/** /support-requests. Any signed-in person may contact support. */
import { apiHandler } from "@/backend/http/handler";
import { createSupportRequest, supportRequestSchema } from "@/backend/modules/support/service";

export const supportCreate = apiHandler({ name: "support.create", idempotent: true }, async (context) => ({
  status: 201,
  data: await createSupportRequest(context, context.body(supportRequestSchema)),
}));
