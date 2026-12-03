import "server-only";

/**
 * One action on many prompts. Prompts the action does not apply to are skipped with a reason; the
 * rest change in one transaction. A single statement handles any number of ids.
 */
import { z } from "zod";

import { MAX_BULK_PROMPTS, MAX_PROMPTS_PER_WEBSITE } from "@/shared/domain/limits";
import { matchKeys } from "@/shared/domain/prompts/prompt-text";
import { atomic, prepare, raw, type Statement } from "@/backend/db/atomic";
import type { PromptStatus } from "@/backend/db/schema";
import { conflict, invalid, versionConflict } from "@/backend/http/errors";
import type { ApiContext } from "@/backend/http/handler";
import { newChangeId, newId } from "@/backend/core/ids";
import { activityPerRowStatement } from "@/backend/logs/activity";
import { assertWritableWebsite, stillAuthorized, websiteWritable, type WebsiteScope } from "@/backend/tenancy/guard";
import { websiteActivity } from "@/backend/modules/websites/service";
import { activeLimitReached, activePromptRoom, activePromptUsage, assertGroup, groupExists, isDuplicateWording } from "@/backend/modules/prompts/shared";

export const BULK_ACTIONS = ["activate", "pause", "archive", "restore", "move_to_group", "copy"] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];

export const bulkSchema = z
  .strictObject({
    action: z.enum(BULK_ACTIONS),
    promptIds: z
      .array(z.string().min(1).max(64))
      .min(1, "Choose at least one prompt.")
      .max(MAX_BULK_PROMPTS, `Choose up to ${MAX_BULK_PROMPTS} prompts at a time.`)
      .transform((ids) => [...new Set(ids)]),
    /** For move_to_group; null means ungrouped. */
    groupId: z.string().max(64).nullable().optional(),
    /** For copy: another website of the same organization. */
    targetWebsiteId: z.string().min(1).max(64).optional(),
  })
  .superRefine((input, context) => {
    if (input.action === "move_to_group" && input.groupId === undefined) context.addIssue({ code: "custom", path: ["groupId"], message: "Choose a group, or null for ungrouped." });
    if (input.action === "copy" && !input.targetWebsiteId) context.addIssue({ code: "custom", path: ["targetWebsiteId"], message: "Choose the website to copy to." });
  });

const STATUS_ACTIONS: Partial<Record<BulkAction, { from: PromptStatus[]; to: PromptStatus }>> = {
  activate: { from: ["draft", "paused"], to: "active" },
  pause: { from: ["active"], to: "paused" },
  archive: { from: ["draft", "active", "paused"], to: "archived" },
  restore: { from: ["archived"], to: "draft" },
};

type Row = {
  id: string;
  status: PromptStatus;
  groupId: string | null;
  text: string;
  topic: string | null;
  intent: string;
  scope: string;
  source: string;
  isCore: number;
  market: string;
  language: string;
  strict: string;
};
export type SkipReason = "not_found" | "wrong_status" | "no_change" | "duplicate" | "changed";

type Input = z.output<typeof bulkSchema>;

/** Why this prompt would not change, or null when it will. Copy checks duplicates separately. */
export function skipReason(row: Pick<Row, "status" | "groupId">, input: Pick<Input, "action" | "groupId">): SkipReason | null {
  const move = STATUS_ACTIONS[input.action];
  if (move) return move.from.includes(row.status) ? null : "wrong_status";
  if (input.action === "copy") return null;
  if (row.status === "archived") return "wrong_status";
  return (row.groupId ?? null) === (input.groupId ?? null) ? "no_change" : null;
}

const wordingId = (row: { market: string; language: string; strict: string }) => `${row.market}|${row.language}|${row.strict}`;

/** The strict keys already used by prompts of a website that are not archived. */
async function takenWordings(context: ApiContext, websiteId: string): Promise<Set<string>> {
  const { results } = await prepare(
    context.d1,
    raw(`select market as market, language as language, match_key_strict as strict from prompts where website_id = ? and status <> 'archived' limit ?`, websiteId, MAX_PROMPTS_PER_WEBSITE),
  ).all<{ market: string; language: string; strict: string }>();
  return new Set(results.map(wordingId));
}

async function loadRows(context: ApiContext, scope: WebsiteScope, ids: string[]) {
  const { results } = await prepare(
    context.d1,
    raw(
      `select id as id, status as status, group_id as groupId, text as text, topic as topic, intent as intent, scope as scope,
              source as source, is_core as isCore, market as market, language as language, match_key_strict as strict
         from prompts where website_id = ? and organization_id = ? and id in (select value from json_each(?))`,
      scope.websiteId,
      scope.organizationId,
      JSON.stringify(ids),
    ),
  ).all<Row>();
  return new Map(results.map((row) => [row.id, row]));
}

export async function bulkPrompts(context: ApiContext, scope: WebsiteScope, input: Input) {
  assertWritableWebsite(scope);
  if (input.action === "move_to_group") await assertGroup(context, scope, input.groupId ?? null);
  const found = await loadRows(context, scope, input.promptIds);
  const skipped: { id: string; reason: SkipReason }[] = [];
  const eligible: string[] = [];
  // A restore must not bring back wording that another prompt uses now.
  const taken = input.action === "restore" ? await takenWordings(context, scope.websiteId) : null;
  for (const id of input.promptIds) {
    const row = found.get(id);
    let reason = row ? skipReason(row, input) : "not_found";
    if (!reason && row && taken) {
      if (taken.has(wordingId(row))) reason = "duplicate";
      else taken.add(wordingId(row));
    }
    if (reason) skipped.push({ id, reason });
    else eligible.push(id);
  }
  if (eligible.length === 0) return { applied: [] as string[], skipped };

  const changeId = newChangeId();
  const ids = JSON.stringify(eligible);
  const writable = websiteWritable(scope);
  const actor = stillAuthorized(scope);
  const target = raw(`website_id = ? and organization_id = ? and id in (select value from json_each(?)) and ${writable.sql} and ${actor.sql}`, scope.websiteId, scope.organizationId, ids, ...writable.params, ...actor.params);
  const changedRows = raw("select id from prompts where change_id = ?", changeId);
  const move = STATUS_ACTIONS[input.action];
  const statements: Statement[] = [];

  if (move) {
    const room = move.to === "active" ? activePromptRoom(scope.organizationId, eligible.length, raw("ap.id not in (select value from json_each(?))", ids)) : raw("1 = 1");
    statements.push(
      raw(
        `update prompts set status = ?, archived_at = case when ? = 'archived' then ? else null end, version = version + 1, change_id = ?, updated_at = ?
          where ${target.sql} and status in (select value from json_each(?)) and ${room.sql}`,
        move.to,
        move.to,
        context.now,
        changeId,
        context.now,
        ...target.params,
        JSON.stringify(move.from),
        ...room.params,
      ),
    );
  } else {
    const group = groupExists(scope, input.groupId ?? null);
    statements.push(
      raw(
        `update prompts set group_id = ?, version = version + 1, change_id = ?, updated_at = ? where ${target.sql} and status <> 'archived' and ${group.sql}`,
        input.groupId ?? null,
        changeId,
        context.now,
        ...target.params,
        ...group.params,
      ),
    );
  }

  const event = websiteActivity(context, scope, scope.websiteId, `prompt.${input.action}`, { bulk: true }, { type: "prompt", id: "" });
  statements.push(activityPerRowStatement(event, changedRows));
  let updated: number;
  try {
    [updated] = await atomic(context.d1, statements);
  } catch (error) {
    if (isDuplicateWording(error)) throw conflict("prompts_changed", "Some of these prompts changed meanwhile. Reload and try again.");
    throw error;
  }
  if (updated === 0) {
    if (move?.to === "active") {
      const usage = await activePromptUsage(context, scope.organizationId);
      if (usage.used + eligible.length > usage.limit) throw activeLimitReached();
    }
    throw versionConflict();
  }

  const changed = await prepare(context.d1, changedRows).all<{ id: string }>();
  const applied = changed.results.map((row) => row.id);
  for (const id of eligible) if (!applied.includes(id)) skipped.push({ id, reason: "changed" });
  return { applied, skipped };
}

/**
 * Copies prompts to another website as drafts, in the target website's market and language. Products
 * and groups are not copied: they belong to the source website.
 */
export async function copyPrompts(context: ApiContext, source: WebsiteScope, destination: WebsiteScope, input: Input) {
  if (destination.organizationId !== source.organizationId || destination.websiteId === source.websiteId) {
    throw invalid({ targetWebsiteId: "Choose another website of this organization." });
  }
  assertWritableWebsite(destination);
  const website = await prepare(context.d1, raw(`select market as market, language as language from websites where id = ?`, destination.websiteId)).first<{ market: string; language: string }>();
  if (!website) throw invalid({ targetWebsiteId: "Choose another website of this organization." });

  const found = await loadRows(context, source, input.promptIds);
  const taken = await takenWordings(context, destination.websiteId);
  const skipped: { id: string; reason: SkipReason }[] = [];
  const items: Record<string, string | number | null>[] = [];
  const sourceIds: string[] = [];
  for (const id of input.promptIds) {
    const row = found.get(id);
    if (!row) {
      skipped.push({ id, reason: "not_found" });
      continue;
    }
    const keys = matchKeys(row.text, row.topic);
    const wording = wordingId({ market: website.market, language: website.language, strict: keys.matchKeyStrict });
    if (taken.has(wording)) {
      skipped.push({ id, reason: "duplicate" });
      continue;
    }
    taken.add(wording);
    sourceIds.push(id);
    items.push({ id: newId("prm"), versionId: newId("pmv"), text: row.text, topic: row.topic, intent: row.intent, scope: row.scope, source: row.source, isCore: row.isCore, strict: keys.matchKeyStrict, loose: keys.matchKeyLoose, search: keys.searchKey, normalizer: keys.normalizerVersion });
  }
  if (items.length === 0) return { applied: [] as string[], created: [] as string[], skipped };

  const changeId = newChangeId();
  const json = JSON.stringify(items);
  const writable = websiteWritable(destination);
  const actor = stillAuthorized(destination);
  const room = raw(`(select count(*) from prompts where website_id = ? and coalesce(change_id, '') <> ?) + ? <= ?`, destination.websiteId, changeId, items.length, MAX_PROMPTS_PER_WEBSITE);
  const created = raw("select id from prompts where change_id = ?", changeId);
  let changes: number[];
  try {
    changes = await atomic(context.d1, [
      raw(
        `insert into prompts (id, organization_id, website_id, group_id, intent, topic, scope, is_core, source, status, market, language,
            current_version, text, match_key_strict, match_key_loose, search_key, normalizer_version, version,
            created_by_user_id, created_by_name, change_id, created_at, updated_at)
         select json_extract(j.value, '$.id'), ?, ?, null, json_extract(j.value, '$.intent'), json_extract(j.value, '$.topic'),
                json_extract(j.value, '$.scope'), json_extract(j.value, '$.isCore'), json_extract(j.value, '$.source'), 'draft', ?, ?, 1,
                json_extract(j.value, '$.text'), json_extract(j.value, '$.strict'), json_extract(j.value, '$.loose'),
                json_extract(j.value, '$.search'), json_extract(j.value, '$.normalizer'), 1, ?, ?, ?, ?, ?
           from json_each(?) j where ${room.sql} and ${writable.sql} and ${actor.sql}`,
        destination.organizationId,
        destination.websiteId,
        website.market,
        website.language,
        destination.userId,
        destination.userName,
        changeId,
        context.now,
        context.now,
        json,
        ...room.params,
        ...writable.params,
        ...actor.params,
      ),
      raw(
        `insert into prompt_versions (id, organization_id, website_id, prompt_id, version, text, change_note, created_by_user_id, created_by_name, created_at)
         select json_extract(j.value, '$.versionId'), p.organization_id, p.website_id, p.id, 1, p.text, 'Copied from another website', ?, ?, ?
           from json_each(?) j join prompts p on p.id = json_extract(j.value, '$.id') and p.change_id = ?`,
        destination.userId,
        destination.userName,
        context.now,
        json,
        changeId,
      ),
      activityPerRowStatement(websiteActivity(context, destination, destination.websiteId, "prompt.copied", { bulk: true }, { type: "prompt", id: "" }), created),
    ]);
  } catch (error) {
    if (isDuplicateWording(error)) throw conflict("prompts_changed", "The target website changed meanwhile. Try again.");
    throw error;
  }
  if (changes[0] === 0) throw conflict("copy_refused", `The prompts were not copied. A website can have up to ${MAX_PROMPTS_PER_WEBSITE} prompts; reload and try again.`);
  context.commit();
  const { results } = await prepare(context.d1, created).all<{ id: string }>();
  return { applied: sourceIds, created: results.map((row) => row.id), skipped };
}
