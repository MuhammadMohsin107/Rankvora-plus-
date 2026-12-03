import "server-only";

/** /organizations/:organizationId/ai-channels and /websites/:websiteId/channels. */
import { apiHandler } from "@/backend/http/handler";
import { getWebsiteChannels, listChannels, setWebsiteChannels, websiteChannelsSchema } from "@/backend/modules/channels/service";
import { requireOrganization, requireWebsite } from "@/backend/tenancy/guard";

export const organizationChannels = apiHandler({ name: "channels.organization" }, async (context) => {
  await requireOrganization(context, context.params.organizationId, "integration.read");
  return { data: await listChannels(context) };
});

export const websiteChannelsGet = apiHandler({ name: "channels.website" }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "website.read");
  return { data: await getWebsiteChannels(context, scope) };
});

export const websiteChannelsSet = apiHandler({ name: "channels.website_set" }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "website.channels.manage");
  return { data: await setWebsiteChannels(context, scope, context.body(websiteChannelsSchema)) };
});
