/**
 * AI providers and monitored channels (backend plan 3.11). A provider is whose API we call; a channel is
 * what customers measure. Only OpenAI exists at launch, with and without web search. Reference rows come
 * from a migration; customers can only choose which channels each website tracks.
 */
import { sql } from "drizzle-orm";
import { check, foreignKey, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { createdAt, instant, oneOf, updatedAt } from "./columns";
import { websites } from "./websites";

export const PROVIDER_IDS = ["openai"] as const;
export const PROVIDER_STATUSES = ["enabled", "disabled"] as const;
export const CHANNEL_STATUSES = ["enabled", "disabled", "retired"] as const;

/** The two launch modes. "web_grounded_auto" is not offered. */
export const SEARCH_MODES = ["model_only", "web_grounded_required"] as const;
export type SearchMode = (typeof SEARCH_MODES)[number];

export const aiProviders = sqliteTable(
  "ai_providers",
  {
    id: text("id", { enum: PROVIDER_IDS }).primaryKey(),
    label: text("label").notNull(),
    status: text("status", { enum: PROVIDER_STATUSES }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  () => [check("ai_providers_status_check", oneOf("status", PROVIDER_STATUSES))],
);

export const aiChannels = sqliteTable(
  "ai_channels",
  {
    id: text("id").primaryKey(),
    providerId: text("provider_id", { enum: PROVIDER_IDS })
      .notNull()
      .references(() => aiProviders.id),
    displayLabel: text("display_label").notNull(),
    apiLabel: text("api_label").notNull(),
    /** Pinned model id. Null until a model is chosen after cost tests; runs are refused while null. */
    model: text("model"),
    searchMode: text("search_mode", { enum: SEARCH_MODES }).notNull(),
    supportsCitations: integer("supports_citations", { mode: "boolean" }).notNull(),
    status: text("status", { enum: CHANNEL_STATUSES }).notNull(),
    sort: integer("sort").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  () => [
    check("ai_channels_search_mode_check", oneOf("search_mode", SEARCH_MODES)),
    check("ai_channels_status_check", oneOf("status", CHANNEL_STATUSES)),
    check("ai_channels_citation_check", sql`search_mode = 'web_grounded_required' or supports_citations = 0`),
  ],
);

/** The channels a website tracks. */
export const websiteChannels = sqliteTable(
  "website_channels",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    websiteId: text("website_id").notNull(),
    channelId: text("channel_id")
      .notNull()
      .references(() => aiChannels.id),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    changedAt: instant("changed_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({ columns: [t.websiteId, t.organizationId], foreignColumns: [websites.id, websites.organizationId], name: "website_channels_website_fk" }),
    uniqueIndex("website_channels_uq").on(t.websiteId, t.channelId),
  ],
);
