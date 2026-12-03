import "server-only";

/** Reads, input rules and conditions shared by the prompt library modules. */
import { z } from "zod";

import {
  looseKey,
  MAX_PROMPT_LENGTH,
  mentionsAnyName,
  MIN_PROMPT_LENGTH,
  NEAR_DUPLICATE_THRESHOLD,
  overlap,
  strictKey,
  wordSet,
} from "@/shared/domain/prompts/prompt-text";
import { MAX_PRODUCTS_PER_PROMPT } from "@/shared/domain/limits";
import { isUniqueViolation, prepare, raw, type Statement } from "@/backend/db/atomic";
import type { PromptIntent, PromptScope, PromptSource, PromptStatus } from "@/backend/db/schema";
import { ApiError, conflict, invalid, notFound } from "@/backend/http/errors";
import type { ApiContext } from "@/backend/http/handler";
import type { WebsiteScope } from "@/backend/tenancy/guard";
import { boundedText, verbatimText } from "@/backend/core/validation";
import { websiteActivity } from "@/backend/modules/websites/service";

/* ───────── Input ───────── */

export const promptText = verbatimText("Prompt text", MIN_PROMPT_LENGTH, MAX_PROMPT_LENGTH).refine(
  (value) => strictKey(value) !== "",
  "Prompt text needs words, not only symbols.",
);
export const topic = boundedText("Topic", 1, 60);
export const groupName = boundedText("Group name", 1, 40);
export const changeNote = boundedText("Change note", 1, 80);

export const productIds = z
  .array(z.string().min(1).max(64))
  .max(MAX_PRODUCTS_PER_PROMPT, `Link up to ${MAX_PRODUCTS_PER_PROMPT} products or services.`)
  .transform((values) => [...new Set(values)]);

/* ───────── Errors ───────── */

export const duplicatePrompt = (promptId?: string) =>
  new ApiError(409, "duplicate_prompt", "This website already has this prompt for that market and language.", undefined, promptId ? { promptId } : undefined);

export const activeLimitReached = () =>
  conflict("active_prompt_limit_reached", "The active prompt limit of this organization is reached. Pause or archive prompts, or keep this one as a draft.");

export const isDuplicateWording = (error: unknown) => isUniqueViolation(error, "prompts.website_id", "prompts.match_key_strict");

export function rethrowDuplicate(error: unknown): never {
  if (isDuplicateWording(error)) throw duplicatePrompt();
  throw error;
}

/* ───────── Active prompt limit ───────── */

/**
 * True when `adding` more prompts fit under the organization's active limit. `excluding` leaves out
 * the rows being switched on, so the answer is the same before and after the write changes them.
 * Prompts of removed websites do not count.
 */
export function activePromptRoom(organizationId: string, adding: number, excluding: Statement): Statement {
  return raw(
    `(select count(*) from prompts ap join websites aw on aw.id = ap.website_id
       where ap.organization_id = ? and ap.status = 'active' and aw.status <> 'removed' and ${excluding.sql}) + ?
     <= (select max_active_prompts from organization_entitlements where organization_id = ?)`,
    organizationId,
    ...excluding.params,
    adding,
    organizationId,
  );
}

export async function activePromptUsage(context: ApiContext, organizationId: string) {
  const row = await prepare(
    context.d1,
    raw(
      `select (select count(*) from prompts ap join websites aw on aw.id = ap.website_id
                where ap.organization_id = e.organization_id and ap.status = 'active' and aw.status <> 'removed') as used,
              e.max_active_prompts as "limit"
         from organization_entitlements e where e.organization_id = ?`,
      organizationId,
    ),
  ).first<{ used: number; limit: number }>();
  if (!row) throw notFound();
  return row;
}

/* ───────── Checks ───────── */

/** A prompt (not archived) with the same strict key for the same market and language. */
export async function findExactWording(context: ApiContext, websiteId: string, market: string, language: string, strict: string, exceptId = "") {
  return prepare(
    context.d1,
    raw(
      `select id as id, status as status from prompts
        where website_id = ? and market = ? and language = ? and match_key_strict = ? and status <> 'archived' and id <> ? limit 1`,
      websiteId,
      market,
      language,
      strict,
      exceptId,
    ),
  ).first<{ id: string; status: PromptStatus }>();
}

/** Similar wording is reported, never blocked: small variants are often on purpose. */
export async function nearDuplicates(context: ApiContext, websiteId: string, market: string, language: string, text: string, exceptId = "") {
  const { results } = await prepare(
    context.d1,
    raw(
      `select id as id, text as text, match_key_loose as loose from prompts
        where website_id = ? and market = ? and language = ? and status <> 'archived' and id <> ?
        order by updated_at desc limit 1000`,
      websiteId,
      market,
      language,
      exceptId,
    ),
  ).all<{ id: string; text: string; loose: string }>();
  const loose = looseKey(text);
  const words = wordSet(text, language);
  return results
    .map((row) => ({ id: row.id, text: row.text, similarity: row.loose === loose ? 1 : Math.round(overlap(words, wordSet(row.text, language)) * 100) / 100 }))
    .filter((row) => row.similarity >= NEAR_DUPLICATE_THRESHOLD)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 5);
}

export const groupExists = (scope: WebsiteScope, groupId: string | null): Statement =>
  raw(`(? is null or exists (select 1 from prompt_groups where id = ? and website_id = ? and removed_at is null))`, groupId, groupId, scope.websiteId);

export async function assertGroup(context: ApiContext, scope: WebsiteScope, groupId: string | null) {
  if (groupId === null) return;
  const check = groupExists(scope, groupId);
  const row = await prepare(context.d1, raw(`select ${check.sql} as found`, ...check.params)).first<{ found: number }>();
  if (!row?.found) throw invalid({ groupId: "That group is not on this website." });
}

export async function assertProducts(context: ApiContext, scope: WebsiteScope, ids: string[]) {
  if (ids.length === 0) return;
  const row = await prepare(
    context.d1,
    raw(
      `select count(*) as found from products_services where website_id = ? and removed_at is null and id in (select value from json_each(?))`,
      scope.websiteId,
      JSON.stringify(ids),
    ),
  ).first<{ found: number }>();
  if (row?.found !== ids.length) throw invalid({ productIds: "Some products or services are not on this website." });
}

/* ───────── Writes shared by create, update and import ───────── */

export function insertProductLinksStatement(context: ApiContext, scope: WebsiteScope, promptId: string, ids: string[], guard: Statement): Statement {
  return raw(
    `insert into prompt_products (prompt_id, product_id, organization_id, website_id, created_at)
     select ?, s.id, ?, ?, ? from products_services s
      where s.website_id = ? and s.removed_at is null and s.id in (select value from json_each(?)) and ${guard.sql}`,
    promptId,
    scope.organizationId,
    scope.websiteId,
    context.now,
    scope.websiteId,
    JSON.stringify(ids),
    ...guard.params,
  );
}

export const promptActivity = (context: ApiContext, scope: WebsiteScope, action: string, promptId: string, metadata?: Record<string, string | number | boolean>) =>
  websiteActivity(context, scope, scope.websiteId, action, metadata, { type: "prompt", id: promptId });

/* ───────── Reads ───────── */

export type PromptRow = {
  id: string;
  websiteId: string;
  groupId: string | null;
  groupName: string | null;
  intent: PromptIntent;
  topic: string | null;
  scope: PromptScope;
  isCore: number;
  source: PromptSource;
  status: PromptStatus;
  currentVersion: number;
  currentVersionId: string;
  text: string;
  market: string;
  language: string;
  version: number;
  createdByName: string;
  createdAt: number;
  updatedAt: number;
  archivedAt: number | null;
};

export const PROMPT_SELECT = `select p.id as id, p.website_id as websiteId, p.group_id as groupId, g.name as groupName, p.intent as intent,
    p.topic as topic, p.scope as scope, p.is_core as isCore, p.source as source, p.status as status, p.current_version as currentVersion,
    cv.id as currentVersionId, p.text as text, p.market as market, p.language as language, p.version as version,
    p.created_by_name as createdByName, p.created_at as createdAt, p.updated_at as updatedAt, p.archived_at as archivedAt
  from prompts p
  join prompt_versions cv on cv.prompt_id = p.id and cv.version = p.current_version
  left join prompt_groups g on g.id = p.group_id and g.removed_at is null`;

const iso = (time: number | null) => (time === null ? null : new Date(time).toISOString());

/** Adds linked products and the brand-or-neutral flag. One query for any number of prompts. */
export async function decoratePrompts(context: ApiContext, rows: PromptRow[], brand: string[]) {
  const { results: links } = await prepare(
    context.d1,
    raw(
      `select pp.prompt_id as promptId, pp.product_id as productId from prompt_products pp
         join products_services s on s.id = pp.product_id and s.removed_at is null
        where pp.prompt_id in (select value from json_each(?)) order by pp.product_id`,
      JSON.stringify(rows.map((row) => row.id)),
    ),
  ).all<{ promptId: string; productId: string }>();
  return rows.map(({ isCore, createdAt, updatedAt, archivedAt, ...row }) => ({
    ...row,
    isCore: isCore === 1,
    mentionsBrand: mentionsAnyName(row.text, brand),
    productIds: links.filter((item) => item.promptId === row.id).map((item) => item.productId),
    createdAt: iso(createdAt) as string,
    updatedAt: iso(updatedAt) as string,
    archivedAt: iso(archivedAt),
  }));
}

export type PromptDto = Awaited<ReturnType<typeof decoratePrompts>>[number];

export async function loadPromptRow(context: ApiContext, scope: WebsiteScope, promptId: string): Promise<PromptRow> {
  const row = await prepare(
    context.d1,
    raw(`${PROMPT_SELECT} where p.id = ? and p.website_id = ? and p.organization_id = ?`, promptId, scope.websiteId, scope.organizationId),
  ).first<PromptRow>();
  if (!row) throw notFound();
  return row;
}
