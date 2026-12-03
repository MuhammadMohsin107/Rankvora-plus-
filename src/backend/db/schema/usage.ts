/**
 * Limits and usage accounting (backend plan 3.10). A reservation holds quota for a run and has no time
 * limit: it closes only when its run is finished. Each job adds its own row to the append-only ledger,
 * which is unique per job, so retries are never charged twice. Nothing writes here until runs exist.
 * Cost values are internal and are never sent to customers.
 */
import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { createdAt, instant, oneOf, updatedAt } from "./columns";
import { organizations } from "./organizations";
import { websites } from "./websites";

export const RESERVATION_METRICS = ["ai_request", "ai_cost"] as const;
export const LEDGER_METRICS = ["ai_request", "search_call", "ai_cost", "analysis_cost"] as const;
export type LedgerMetric = (typeof LEDGER_METRICS)[number];

export const RESERVATION_STATUSES = ["open", "closed"] as const;

export const ENTITLEMENT_SOURCES = ["plan", "override"] as const;

/** Slowest allowed schedule frequency: a plan with "weekly" cannot run daily. */
export const MIN_FREQUENCIES = ["daily", "weekly"] as const;
export type MinFrequency = (typeof MIN_FREQUENCIES)[number];

export const organizationEntitlements = sqliteTable(
  "organization_entitlements",
  {
    organizationId: text("organization_id")
      .primaryKey()
      .references(() => organizations.id),
    maxWebsites: integer("max_websites").notNull(),
    maxMembers: integer("max_members").notNull(),
    maxActivePrompts: integer("max_active_prompts").notNull(),
    monthlyAiRequests: integer("monthly_ai_requests").notNull(),
    minFrequency: text("min_frequency", { enum: MIN_FREQUENCIES }).notNull(),
    retentionMonths: integer("retention_months").notNull(),
    /** A shorter retention after a downgrade starts only on this date (at least 30 days later). */
    retentionEffectiveFrom: instant("retention_effective_from").notNull(),
    /** Millionths of a US dollar. Internal protection only; never serialised to customers. */
    internalCostCeilingMicros: integer("internal_cost_ceiling_micros").notNull(),
    source: text("source", { enum: ENTITLEMENT_SOURCES }).notNull().default("plan"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  () => [
    check(
      "entitlements_non_negative_check",
      sql`max_websites >= 0 and max_members >= 1 and max_active_prompts >= 0 and monthly_ai_requests >= 0 and retention_months >= 1 and internal_cost_ceiling_micros >= 0`,
    ),
    check("entitlements_frequency_check", oneOf("min_frequency", MIN_FREQUENCIES)),
    check("entitlements_source_check", oneOf("source", ENTITLEMENT_SOURCES)),
  ],
);

export const usageReservations = sqliteTable(
  "usage_reservations",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    websiteId: text("website_id"),
    runId: text("run_id"),
    generationId: text("generation_id"),
    metric: text("metric", { enum: RESERVATION_METRICS }).notNull(),
    quantity: integer("quantity").notNull(),
    consumed: integer("consumed").notNull().default(0),
    /** Calendar month in UTC, "2026-11". */
    period: text("period").notNull(),
    status: text("status", { enum: RESERVATION_STATUSES }).notNull().default("open"),
    closedAt: instant("closed_at"),
    changeId: text("change_id"),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({ columns: [t.websiteId, t.organizationId], foreignColumns: [websites.id, websites.organizationId], name: "usage_reservations_website_fk" }),
    uniqueIndex("usage_reservations_run_uq").on(t.runId, t.metric).where(sql`run_id is not null`),
    uniqueIndex("usage_reservations_generation_uq").on(t.generationId, t.metric).where(sql`generation_id is not null`),
    index("usage_reservations_quota_idx").on(t.organizationId, t.metric, t.period, t.status),
    check("usage_reservations_quantity_check", sql`quantity > 0 and consumed >= 0 and consumed <= quantity`),
    check("usage_reservations_metric_check", oneOf("metric", RESERVATION_METRICS)),
    check("usage_reservations_status_check", oneOf("status", RESERVATION_STATUSES)),
  ],
);

export const usageLedger = sqliteTable(
  "usage_ledger",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    websiteId: text("website_id"),
    runId: text("run_id"),
    jobId: text("job_id"),
    generationId: text("generation_id"),
    reservationId: text("reservation_id").references(() => usageReservations.id),
    metric: text("metric", { enum: LEDGER_METRICS }).notNull(),
    quantity: integer("quantity").notNull(),
    provider: text("provider").notNull(),
    channelId: text("channel_id"),
    period: text("period").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({ columns: [t.websiteId, t.organizationId], foreignColumns: [websites.id, websites.organizationId], name: "usage_ledger_website_fk" }),
    uniqueIndex("usage_ledger_job_uq").on(t.jobId, t.metric).where(sql`job_id is not null`),
    uniqueIndex("usage_ledger_generation_uq").on(t.generationId, t.metric).where(sql`generation_id is not null`),
    index("usage_ledger_org_period_idx").on(t.organizationId, t.period, t.metric),
    check("usage_ledger_quantity_check", sql`quantity >= 0`),
    check("usage_ledger_metric_check", oneOf("metric", LEDGER_METRICS)),
  ],
);
