import "server-only";

/** The prompt library: create, search, organise and change status. */
import { z } from "zod";

import { looseKey, matchKeys, searchKey, strictKey } from "@/shared/domain/prompts/prompt-text";
import { MAX_PROMPTS_PER_WEBSITE } from "@/shared/domain/limits";
import { appliedClause, atomic, prepare, raw, type Statement } from "@/backend/db/atomic";
import { PROMPT_INTENTS, PROMPT_SCOPES, PROMPT_SOURCES, type PromptStatus } from "@/backend/db/schema";
import { conflict, invalid, versionConflict } from "@/backend/http/errors";
import type { ApiContext } from "@/backend/http/handler";
import { newChangeId, newId } from "@/backend/core/ids";
import { activityStatement } from "@/backend/logs/activity";
import { decodeCursor, toPage } from "@/backend/http/pagination";
import { assertWritableWebsite, stillAuthorized, websiteWritable, type PromptAccess, type WebsiteScope } from "@/backend/tenancy/guard";
import { language, market, pageQuery, version } from "@/backend/core/validation";
import { brandNames } from "@/backend/modules/brand/profile";
import { listVersions } from "@/backend/modules/prompts/versions";
import {
  activeLimitReached,
  activePromptRoom,
  activePromptUsage,
  assertGroup,
  assertProducts,
  changeNote,
  decoratePrompts,
  duplicatePrompt,
  findExactWording,
  groupExists,
  insertProductLinksStatement,
  loadPromptRow,
  nearDuplicates,
  productIds,
  PROMPT_SELECT,
  promptActivity,
  promptText,
  rethrowDuplicate,
  topic,
  type PromptRow,
} from "@/backend/modules/prompts/shared";

export const createPromptSchema = z.strictObject({
  text: promptText,
  intent: z.enum(PROMPT_INTENTS, { error: "Choose an intent." }),
  topic: topic.nullish(),
  groupId: z.string().max(64).nullish(),
  /** Default to the website's market and language. */
  market: market.optional(),
  language: language.optional(),
  scope: z.enum(PROMPT_SCOPES).default("both"),
  status: z.enum(["draft", "active", "paused"]).default("draft"),
  isCore: z.boolean().default(false),
  /** "imported" is set by the import; "ai_generated" arrives with AI suggestions. */
  source: z.enum(["manual", "template", "research_derived"]).default("manual"),
  productIds: productIds.default([]),
  note: changeNote.nullish(),
});

export const listPromptsSchema = pageQuery.extend({
  q: z.string().trim().max(200).optional(),
  status: z.enum(["draft", "active", "paused", "archived"]).optional(),
  intent: z.enum(PROMPT_INTENTS).optional(),
  scope: z.enum(PROMPT_SCOPES).optional(),
  topic: z.string().trim().max(60).optional(),
  source: z.enum(PROMPT_SOURCES).optional(),
  /** A group id, or "none" for ungrouped prompts. */
  groupId: z.string().max(64).optional(),
  isCore: z.enum(["true", "false"]).optional(),
});

export const updatePromptSchema = z
  .strictObject({
    version,
    intent: z.enum(PROMPT_INTENTS).optional(),
    topic: topic.nullable().optional(),
    groupId: z.string().max(64).nullable().optional(),
    scope: z.enum(PROMPT_SCOPES).optional(),
    isCore: z.boolean().optional(),
    market: market.optional(),
    language: language.optional(),
    productIds: productIds.optional(),
  })
  .refine((input) => Object.keys(input).length > 1, { message: "Nothing to change.", path: ["intent"] });

export const PROMPT_ACTIONS = ["activate", "pause", "resume", "archive", "restore"] as const;
export type PromptAction = (typeof PROMPT_ACTIONS)[number];
export const promptStatusSchema = z.strictObject({ version, action: z.enum(PROMPT_ACTIONS) });

const TRANSITIONS: Record<PromptAction, { from: readonly PromptStatus[]; to: PromptStatus }> = {
  activate: { from: ["draft"], to: "active" },
  pause: { from: ["active"], to: "paused" },
  resume: { from: ["paused"], to: "active" },
  archive: { from: ["draft", "active", "paused"], to: "archived" },
  // A restored prompt never runs by itself.
  restore: { from: ["archived"], to: "draft" },
};

/** The status after the action, or null when it is not allowed from here. */
export function nextPromptStatus(current: PromptStatus, action: PromptAction): PromptStatus | null {
  const rule = TRANSITIONS[action];
  return rule.from.includes(current) ? rule.to : null;
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

function filters(scope: WebsiteScope, query: z.output<typeof listPromptsSchema>): Statement {
  const clauses = ["p.website_id = ?", "p.organization_id = ?"];
  const params: unknown[] = [scope.websiteId, scope.organizationId];
  const add = (clause: string, ...values: unknown[]) => {
    clauses.push(clause);
    params.push(...values);
  };
  if (query.status) add("p.status = ?", query.status);
  if (query.intent) add("p.intent = ?", query.intent);
  if (query.scope) add("p.scope = ?", query.scope);
  if (query.topic) add("p.topic = ?", query.topic);
  if (query.source) add("p.source = ?", query.source);
  if (query.groupId === "none") add("p.group_id is null");
  else if (query.groupId) add("p.group_id = ?", query.groupId);
  if (query.isCore) add("p.is_core = ?", query.isCore === "true");
  if (query.q) {
    // The query is normalised like the stored search key, so Urdu and Arabic match reliably.
    const key = looseKey(query.q);
    if (key) add("p.search_key like ? escape '\\'", `%${escapeLike(key)}%`);
    else add("p.text like ? escape '\\'", `%${escapeLike(query.q)}%`);
  }
  return raw(clauses.join(" and "), ...params);
}

export async function listPrompts(context: ApiContext, scope: WebsiteScope, query: z.output<typeof listPromptsSchema>) {
  const where = filters(scope, query);
  const after = query.cursor ? decodeCursor(query.cursor) : null;
  const [rows, counts] = await context.d1.batch([
    prepare(
      context.d1,
      raw(
        `${PROMPT_SELECT} where ${where.sql}${after ? " and (p.created_at < ? or (p.created_at = ? and p.id < ?))" : ""} order by p.created_at desc, p.id desc limit ?`,
        ...where.params,
        ...(after ? [after.at, after.at, after.id] : []),
        query.limit + 1,
      ),
    ),
    prepare(context.d1, raw(`select status as status, count(*) as total from prompts where website_id = ? group by status`, scope.websiteId)),
  ]);
  const { items, nextCursor } = toPage(rows.results as PromptRow[], query.limit);
  const summary = { draft: 0, active: 0, paused: 0, archived: 0 };
  for (const row of counts.results as { status: keyof typeof summary; total: number }[]) summary[row.status] = row.total;
  return {
    items: await decoratePrompts(context, items, await brandNames(context, scope)),
    nextCursor,
    summary,
    activeLimit: await activePromptUsage(context, scope.organizationId),
  };
}

export async function loadPromptDto(context: ApiContext, scope: WebsiteScope, promptId: string) {
  const [dto] = await decoratePrompts(context, [await loadPromptRow(context, scope, promptId)], await brandNames(context, scope));
  return dto;
}

export async function createPrompt(context: ApiContext, scope: WebsiteScope, input: z.output<typeof createPromptSchema>) {
  assertWritableWebsite(scope);
  const activating = input.status === "active";
  const website = await prepare(context.d1, raw(`select market as market, language as language from websites where id = ?`, scope.websiteId)).first<{ market: string; language: string }>();
  const wording = { market: input.market ?? website?.market ?? "", language: input.language ?? website?.language ?? "" };
  const keys = matchKeys(input.text, input.topic ?? null);
  const existing = await findExactWording(context, scope.websiteId, wording.market, wording.language, keys.matchKeyStrict);
  if (existing) throw duplicatePrompt(existing.id);
  const groupId = input.groupId ?? null;
  await assertGroup(context, scope, groupId);
  await assertProducts(context, scope, input.productIds);

  const id = newId("prm");
  const changeId = newChangeId();
  const guard = appliedClause({ table: "prompts", id, changeId });
  const writable = websiteWritable(scope);
  const actor = stillAuthorized(scope);
  const group = groupExists(scope, groupId);
  const room = activating ? activePromptRoom(scope.organizationId, 1, raw("ap.id <> ?", id)) : raw("1 = 1");
  const { now } = context;
  let inserted: number;
  try {
    [inserted] = await atomic(context.d1, [
      raw(
        `insert into prompts (id, organization_id, website_id, group_id, intent, topic, scope, is_core, source, status, market, language,
           current_version, text, match_key_strict, match_key_loose, search_key, normalizer_version, version,
           created_by_user_id, created_by_name, change_id, created_at, updated_at)
         select ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?
          where (select count(*) from prompts where website_id = ?) < ?
            and ${room.sql} and ${group.sql} and ${writable.sql} and ${actor.sql}`,
        id,
        scope.organizationId,
        scope.websiteId,
        groupId,
        input.intent,
        input.topic ?? null,
        input.scope,
        input.isCore,
        input.source,
        input.status,
        wording.market,
        wording.language,
        input.text,
        keys.matchKeyStrict,
        keys.matchKeyLoose,
        keys.searchKey,
        keys.normalizerVersion,
        scope.userId,
        scope.userName,
        changeId,
        now,
        now,
        scope.websiteId,
        MAX_PROMPTS_PER_WEBSITE,
        ...room.params,
        ...group.params,
        ...writable.params,
        ...actor.params,
      ),
      raw(
        `insert into prompt_versions (id, organization_id, website_id, prompt_id, version, text, change_note, created_by_user_id, created_by_name, created_at)
         select ?, organization_id, website_id, id, 1, text, ?, ?, ?, ? from prompts where id = ? and change_id = ?`,
        newId("pmv"),
        input.note ?? null,
        scope.userId,
        scope.userName,
        now,
        id,
        changeId,
      ),
      insertProductLinksStatement(context, scope, id, input.productIds, guard),
      activityStatement(promptActivity(context, scope, "prompt.created", id, { status: input.status, source: input.source }), guard),
    ]);
  } catch (error) {
    rethrowDuplicate(error);
  }
  if (inserted === 0) {
    const usage = await activePromptUsage(context, scope.organizationId);
    if (activating && usage.used >= usage.limit) throw activeLimitReached();
    throw conflict("prompt_not_added", `The prompt was not added. A website can have up to ${MAX_PROMPTS_PER_WEBSITE} prompts; reload and try again.`);
  }
  context.commit();
  return {
    prompt: await loadPromptDto(context, scope, id),
    nearDuplicates: await nearDuplicates(context, scope.websiteId, wording.market, wording.language, input.text, id),
  };
}

export async function getPrompt(context: ApiContext, scope: PromptAccess) {
  return {
    prompt: await loadPromptDto(context, scope, scope.promptId),
    versions: await listVersions(context, scope),
  };
}

/** Organisation and tracking settings. Wording changes go through a new version instead. */
export async function updatePrompt(context: ApiContext, scope: PromptAccess, input: z.output<typeof updatePromptSchema>) {
  assertWritableWebsite(scope);
  const current = await loadPromptDto(context, scope, scope.promptId);
  const next = {
    intent: input.intent ?? current.intent,
    topic: input.topic === undefined ? current.topic : input.topic,
    groupId: input.groupId === undefined ? current.groupId : input.groupId,
    scope: input.scope ?? current.scope,
    isCore: input.isCore ?? current.isCore,
    market: input.market ?? current.market,
    language: input.language ?? current.language,
    productIds: input.productIds ? [...input.productIds].sort() : current.productIds,
  };
  const changed = (Object.keys(next) as (keyof typeof next)[]).filter((field) => JSON.stringify(next[field]) !== JSON.stringify(current[field]));
  if (changed.length === 0) throw invalid({ intent: "Nothing changed." });
  if (current.status === "archived") throw conflict("prompt_archived", "Restore the prompt before changing it.");
  await assertGroup(context, scope, next.groupId);
  if (changed.includes("productIds")) await assertProducts(context, scope, next.productIds);
  if (changed.includes("market") || changed.includes("language")) {
    const existing = await findExactWording(context, scope.websiteId, next.market, next.language, strictKey(current.text), scope.promptId);
    if (existing) throw duplicatePrompt(existing.id);
  }

  const changeId = newChangeId();
  const guard = appliedClause({ table: "prompts", id: scope.promptId, changeId });
  const group = groupExists(scope, next.groupId);
  const writable = websiteWritable(scope);
  const actor = stillAuthorized(scope);
  const statements: Statement[] = [
    raw(
      `update prompts set intent = ?, topic = ?, group_id = ?, scope = ?, is_core = ?, market = ?, language = ?, search_key = ?,
          version = version + 1, change_id = ?, updated_at = ?
        where id = ? and website_id = ? and version = ? and status <> 'archived'
          and ${group.sql} and ${writable.sql} and ${actor.sql}`,
      next.intent,
      next.topic,
      next.groupId,
      next.scope,
      next.isCore,
      next.market,
      next.language,
      searchKey(current.text, next.topic),
      changeId,
      context.now,
      scope.promptId,
      scope.websiteId,
      input.version,
      ...group.params,
      ...writable.params,
      ...actor.params,
    ),
  ];
  if (changed.includes("productIds")) {
    statements.push(raw(`delete from prompt_products where prompt_id = ? and ${guard.sql}`, scope.promptId, ...guard.params));
    statements.push(insertProductLinksStatement(context, scope, scope.promptId, next.productIds, guard));
  }
  statements.push(activityStatement(promptActivity(context, scope, "prompt.updated", scope.promptId, { fields: changed.join(",") }), guard));
  let updated: number;
  try {
    [updated] = await atomic(context.d1, statements);
  } catch (error) {
    rethrowDuplicate(error);
  }
  if (updated === 0) throw versionConflict();
  return loadPromptDto(context, scope, scope.promptId);
}

export async function changePromptStatus(context: ApiContext, scope: PromptAccess, input: z.output<typeof promptStatusSchema>) {
  assertWritableWebsite(scope);
  const current = await loadPromptRow(context, scope, scope.promptId);
  const target = nextPromptStatus(current.status, input.action);
  if (!target) throw conflict("invalid_transition", `You cannot ${input.action} a prompt that is ${current.status}.`);
  const activating = target === "active";
  // While archived, another prompt may have taken the same wording.
  if (input.action === "restore") {
    const existing = await findExactWording(context, scope.websiteId, current.market, current.language, strictKey(current.text), scope.promptId);
    if (existing) throw duplicatePrompt(existing.id);
  }

  const changeId = newChangeId();
  const guard = appliedClause({ table: "prompts", id: scope.promptId, changeId });
  const writable = websiteWritable(scope);
  const actor = stillAuthorized(scope);
  const room = activating ? activePromptRoom(scope.organizationId, 1, raw("ap.id <> ?", scope.promptId)) : raw("1 = 1");
  let updated: number;
  try {
    [updated] = await atomic(context.d1, [
      raw(
        `update prompts set status = ?, archived_at = case when ? = 'archived' then ? else null end, version = version + 1, change_id = ?, updated_at = ?
          where id = ? and website_id = ? and version = ? and status = ? and ${room.sql} and ${writable.sql} and ${actor.sql}`,
        target,
        target,
        context.now,
        changeId,
        context.now,
        scope.promptId,
        scope.websiteId,
        input.version,
        current.status,
        ...room.params,
        ...writable.params,
        ...actor.params,
      ),
      activityStatement(promptActivity(context, scope, `prompt.${input.action}`, scope.promptId, { from: current.status, to: target }), guard),
    ]);
  } catch (error) {
    rethrowDuplicate(error);
  }
  if (updated === 0) {
    if (activating) {
      const usage = await activePromptUsage(context, scope.organizationId);
      if (usage.used >= usage.limit) throw activeLimitReached();
    }
    throw versionConflict();
  }
  return loadPromptDto(context, scope, scope.promptId);
}

/** What happened to one prompt, with who did it. */
export async function promptHistory(context: ApiContext, scope: PromptAccess) {
  const { results } = await prepare(
    context.d1,
    raw(
      `select id as id, action as action, actor_name as actorName, metadata as metadata, created_at as createdAt from activity_logs
        where organization_id = ? and website_id = ? and target_type = 'prompt' and target_id = ? order by created_at desc, id desc limit 200`,
      scope.organizationId,
      scope.websiteId,
      scope.promptId,
    ),
  ).all<{ id: string; action: string; actorName: string | null; metadata: string | null; createdAt: number }>();
  return results.map((row) => ({
    ...row,
    metadata: row.metadata ? (JSON.parse(row.metadata) as Record<string, unknown>) : {},
    createdAt: new Date(row.createdAt).toISOString(),
  }));
}
