/**
 * The prompt library. A prompt row holds how it is organized and tracked; every wording change is a new
 * immutable version (triggers). Wording is stored exactly as submitted. The match and search keys are
 * derived from it (src/shared/domain/prompts/prompt-text.ts) and can be rebuilt.
 */
import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { createdAt, instant, oneOf, updatedAt } from "./columns";
import { productsServices } from "./catalog";
import { websites } from "./websites";

export const PROMPT_INTENTS = ["discovery", "recommendation", "comparison", "alternative", "product_service", "local_market", "informational"] as const;
export type PromptIntent = (typeof PROMPT_INTENTS)[number];

/** Prompts are never deleted by the app; only the purge job removes them with their website. */
export const PROMPT_STATUSES = ["draft", "active", "paused", "archived"] as const;
export type PromptStatus = (typeof PROMPT_STATUSES)[number];

/** Which modules may use the prompt. */
export const PROMPT_SCOPES = ["audit", "monitoring", "both"] as const;
export type PromptScope = (typeof PROMPT_SCOPES)[number];

export const PROMPT_SOURCES = ["manual", "ai_generated", "imported", "research_derived", "template"] as const;
export type PromptSource = (typeof PROMPT_SOURCES)[number];

export const promptGroups = sqliteTable(
  "prompt_groups",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    websiteId: text("website_id").notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    removedAt: instant("removed_at"),
    version: integer("version").notNull().default(1),
    createdByUserId: text("created_by_user_id").notNull(),
    changeId: text("change_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({ columns: [t.websiteId, t.organizationId], foreignColumns: [websites.id, websites.organizationId], name: "prompt_groups_website_fk" }),
    uniqueIndex("prompt_groups_id_website_org_uq").on(t.id, t.websiteId, t.organizationId),
    uniqueIndex("prompt_groups_name_uq").on(t.websiteId, t.nameKey).where(sql`removed_at is null`),
  ],
);

export const prompts = sqliteTable(
  "prompts",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    websiteId: text("website_id").notNull(),
    groupId: text("group_id"),
    intent: text("intent", { enum: PROMPT_INTENTS }).notNull(),
    topic: text("topic"),
    scope: text("scope", { enum: PROMPT_SCOPES }).notNull(),
    isCore: integer("is_core", { mode: "boolean" }).notNull().default(false),
    source: text("source", { enum: PROMPT_SOURCES }).notNull(),
    status: text("status", { enum: PROMPT_STATUSES }).notNull().default("draft"),
    market: text("market").notNull(),
    language: text("language").notNull(),
    /** Copies of the newest version, for lists, search and the duplicate rule. */
    currentVersion: integer("current_version").notNull(),
    text: text("text").notNull(),
    /** Two prompts with the same strict key (same market and language) are one prompt: blocked. */
    matchKeyStrict: text("match_key_strict").notNull(),
    /** Looser forms (no Arabic vowel marks, unified letters and digits): a match only warns. */
    matchKeyLoose: text("match_key_loose").notNull(),
    /** Loose form of the wording and topic, for search. */
    searchKey: text("search_key").notNull(),
    normalizerVersion: integer("normalizer_version").notNull(),
    archivedAt: instant("archived_at"),
    version: integer("version").notNull().default(1),
    createdByUserId: text("created_by_user_id").notNull(),
    createdByName: text("created_by_name").notNull(),
    changeId: text("change_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({ columns: [t.websiteId, t.organizationId], foreignColumns: [websites.id, websites.organizationId], name: "prompts_website_fk" }),
    foreignKey({ columns: [t.groupId, t.websiteId, t.organizationId], foreignColumns: [promptGroups.id, promptGroups.websiteId, promptGroups.organizationId], name: "prompts_group_fk" }),
    uniqueIndex("prompts_id_website_org_uq").on(t.id, t.websiteId, t.organizationId),
    uniqueIndex("prompts_wording_uq").on(t.websiteId, t.market, t.language, t.matchKeyStrict).where(sql`status <> 'archived'`),
    index("prompts_loose_idx").on(t.websiteId, t.matchKeyLoose),
    index("prompts_website_idx").on(t.websiteId, t.status, t.createdAt, t.id),
    index("prompts_group_idx").on(t.websiteId, t.groupId),
    index("prompts_org_status_idx").on(t.organizationId, t.status),
    check("prompts_intent_check", oneOf("intent", PROMPT_INTENTS)),
    check("prompts_scope_check", oneOf("scope", PROMPT_SCOPES)),
    check("prompts_status_check", oneOf("status", PROMPT_STATUSES)),
    check("prompts_source_check", oneOf("source", PROMPT_SOURCES)),
  ],
);

export const promptVersions = sqliteTable(
  "prompt_versions",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    websiteId: text("website_id").notNull(),
    promptId: text("prompt_id").notNull(),
    version: integer("version").notNull(),
    /** Exactly what is sent to a provider. */
    text: text("text").notNull(),
    changeNote: text("change_note"),
    createdByUserId: text("created_by_user_id").notNull(),
    createdByName: text("created_by_name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({ columns: [t.promptId, t.websiteId, t.organizationId], foreignColumns: [prompts.id, prompts.websiteId, prompts.organizationId], name: "prompt_versions_prompt_fk" }),
    uniqueIndex("prompt_versions_number_uq").on(t.promptId, t.version),
    uniqueIndex("prompt_versions_id_prompt_uq").on(t.id, t.promptId),
  ],
);

/** The products or services a prompt is about. */
export const promptProducts = sqliteTable(
  "prompt_products",
  {
    promptId: text("prompt_id").notNull(),
    productId: text("product_id").notNull(),
    organizationId: text("organization_id").notNull(),
    websiteId: text("website_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({ columns: [t.promptId, t.websiteId, t.organizationId], foreignColumns: [prompts.id, prompts.websiteId, prompts.organizationId], name: "prompt_products_prompt_fk" }),
    foreignKey({ columns: [t.productId, t.websiteId, t.organizationId], foreignColumns: [productsServices.id, productsServices.websiteId, productsServices.organizationId], name: "prompt_products_product_fk" }),
    uniqueIndex("prompt_products_uq").on(t.promptId, t.productId),
  ],
);
