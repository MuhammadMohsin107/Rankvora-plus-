import "server-only";

/**
 * Monitored AI channels (backend plan 3.11). Customers see the supported channels and choose which ones
 * each website tracks. They never enter API keys. Only enabled channels can be chosen.
 */
import { z } from "zod";

import { appliedClause, atomic, prepare, raw, type Statement } from "@/backend/db/atomic";
import type { SearchMode } from "@/backend/db/schema";
import { ApiError, invalid, versionConflict } from "@/backend/http/errors";
import type { ApiContext } from "@/backend/http/handler";
import { newChangeId, newId } from "@/backend/core/ids";
import { activityStatement } from "@/backend/logs/activity";
import { assertWritableWebsite, stillAuthorized, websiteWritable, type WebsiteScope } from "@/backend/tenancy/guard";
import { websiteActivity } from "@/backend/modules/websites/service";
import { version } from "@/backend/core/validation";

type ChannelRow = {
  id: string;
  providerId: string;
  providerLabel: string;
  displayLabel: string;
  apiLabel: string;
  model: string | null;
  searchMode: SearchMode;
  supportsCitations: number;
};

const CHANNEL_SELECT = `select c.id as id, c.provider_id as providerId, p.label as providerLabel, c.display_label as displayLabel,
    c.api_label as apiLabel, c.model as model, c.search_mode as searchMode, c.supports_citations as supportsCitations
  from ai_channels c join ai_providers p on p.id = c.provider_id
  where c.status = 'enabled' and p.status = 'enabled'`;

const toChannel = (row: ChannelRow) => ({ ...row, supportsCitations: row.supportsCitations === 1 });

export async function listChannels(context: ApiContext) {
  const { results } = await prepare(context.d1, raw(`${CHANNEL_SELECT} order by c.sort, c.id`)).all<ChannelRow>();
  return results.map(toChannel);
}

export async function getWebsiteChannels(context: ApiContext, scope: WebsiteScope) {
  const [channels, selected, website] = await Promise.all([
    listChannels(context),
    prepare(context.d1, raw(`select channel_id as channelId from website_channels where website_id = ? and organization_id = ? and enabled = 1`, scope.websiteId, scope.organizationId)).all<{ channelId: string }>(),
    prepare(context.d1, raw(`select version as version from websites where id = ?`, scope.websiteId)).first<{ version: number }>(),
  ]);
  const chosen = new Set(selected.results.map((row) => row.channelId));
  return { version: website?.version ?? 1, channels: channels.map((channel) => ({ ...channel, selected: chosen.has(channel.id) })) };
}

export const websiteChannelsSchema = z.strictObject({
  version,
  channelIds: z
    .array(z.string().min(1).max(64))
    .min(1, "Choose at least one AI channel.")
    .max(20)
    .transform((ids) => [...new Set(ids)]),
});

export async function setWebsiteChannels(context: ApiContext, scope: WebsiteScope, input: z.output<typeof websiteChannelsSchema>) {
  assertWritableWebsite(scope);
  const available = new Set((await listChannels(context)).map((channel) => channel.id));
  if (input.channelIds.some((id) => !available.has(id))) {
    throw new ApiError(422, "channel_not_available", "One of these AI channels is not available.", { channelIds: "Choose from the available channels." });
  }
  const current = await getWebsiteChannels(context, scope);
  const before = current.channels.filter((channel) => channel.selected).map((channel) => channel.id).sort();
  if (JSON.stringify(before) === JSON.stringify([...input.channelIds].sort())) throw invalid({ channelIds: "Nothing changed." });

  const changeId = newChangeId();
  const guard = appliedClause({ table: "websites", id: scope.websiteId, changeId });
  const writable = websiteWritable(scope);
  const actor = stillAuthorized(scope);
  const items = JSON.stringify(input.channelIds.map((channelId) => ({ id: newId("wch"), channelId })));
  const statements: Statement[] = [
    // The website version protects the selection against two people saving at once.
    raw(
      `update websites set version = version + 1, change_id = ?, updated_at = ?
        where id = ? and organization_id = ? and version = ? and ${writable.sql} and ${actor.sql}`,
      changeId,
      context.now,
      scope.websiteId,
      scope.organizationId,
      input.version,
      ...writable.params,
      ...actor.params,
    ),
    raw(`delete from website_channels where website_id = ? and ${guard.sql}`, scope.websiteId, ...guard.params),
    raw(
      `insert into website_channels (id, organization_id, website_id, channel_id, enabled, changed_at, created_at)
       select json_extract(j.value, '$.id'), ?, ?, json_extract(j.value, '$.channelId'), 1, ?, ? from json_each(?) j where ${guard.sql}`,
      scope.organizationId,
      scope.websiteId,
      context.now,
      context.now,
      items,
      ...guard.params,
    ),
    activityStatement(websiteActivity(context, scope, scope.websiteId, "website.channels_changed", { count: input.channelIds.length }), guard),
  ];
  const [updated] = await atomic(context.d1, statements);
  if (updated === 0) throw versionConflict();
  return getWebsiteChannels(context, scope);
}
