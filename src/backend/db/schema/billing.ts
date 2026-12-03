/**
 * Manual billing (backend plan 3.9, 5.2). Customers never switch plans themselves: they request a
 * change, the operator decides, and limits change only when the change is applied. No payment is
 * taken anywhere. Invoices are entered by the operator and are read-only for customers.
 */
import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { createdAt, instant, oneOf, updatedAt } from "./columns";
import { organizations } from "./organizations";

export const PLAN_IDS = ["starter", "growth", "agency"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const PLAN_STATUSES = ["available", "retired"] as const;

export const SUBSCRIPTION_STATUSES = ["active", "past_due", "suspended", "ended"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const PLAN_CHANGE_STATUSES = ["pending", "approved", "rejected", "cancelled", "applied"] as const;
export type PlanChangeStatus = (typeof PLAN_CHANGE_STATUSES)[number];

export const INVOICE_STATUSES = ["open", "paid", "failed", "refunded", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const plans = sqliteTable(
  "plans",
  {
    id: text("id", { enum: PLAN_IDS }).primaryKey(),
    name: text("name").notNull(),
    /** What the customer pays per month, US cents. */
    priceCents: integer("price_cents").notNull(),
    /** JSON: {websites, activePrompts, members, aiRequests, minFrequency, retentionMonths}. */
    limits: text("limits").notNull(),
    /** JSON: {aiCostCeilingMicros}. Never serialised to customers. */
    internal: text("internal").notNull(),
    status: text("status", { enum: PLAN_STATUSES }).notNull().default("available"),
    sort: integer("sort").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  () => [
    check("plans_status_check", oneOf("status", PLAN_STATUSES)),
    check("plans_json_check", sql`json_valid(limits) and json_valid(internal)`),
  ],
);

export const organizationSubscriptions = sqliteTable(
  "organization_subscriptions",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    planId: text("plan_id", { enum: PLAN_IDS })
      .notNull()
      .references(() => plans.id),
    status: text("status", { enum: SUBSCRIPTION_STATUSES }).notNull().default("active"),
    startsAt: instant("starts_at").notNull(),
    endsAt: instant("ends_at"),
    assignedBy: text("assigned_by").notNull(),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("subscriptions_one_current_uq").on(t.organizationId).where(sql`status <> 'ended'`),
    check("subscriptions_status_check", oneOf("status", SUBSCRIPTION_STATUSES)),
  ],
);

export const planChangeRequests = sqliteTable(
  "plan_change_requests",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    fromPlanId: text("from_plan_id", { enum: PLAN_IDS })
      .notNull()
      .references(() => plans.id),
    toPlanId: text("to_plan_id", { enum: PLAN_IDS })
      .notNull()
      .references(() => plans.id),
    note: text("note"),
    status: text("status", { enum: PLAN_CHANGE_STATUSES }).notNull().default("pending"),
    requestedByUserId: text("requested_by_user_id").notNull(),
    requestedByName: text("requested_by_name").notNull(),
    decidedByOperator: text("decided_by_operator"),
    decisionNote: text("decision_note"),
    decidedAt: instant("decided_at"),
    effectiveAt: instant("effective_at"),
    appliedAt: instant("applied_at"),
    version: integer("version").notNull().default(1),
    changeId: text("change_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("plan_change_requests_one_open_uq").on(t.organizationId).where(sql`status in ('pending', 'approved')`),
    index("plan_change_requests_org_idx").on(t.organizationId, t.createdAt),
    check("plan_change_requests_status_check", oneOf("status", PLAN_CHANGE_STATUSES)),
    check("plan_change_requests_note_check", sql`note is null or length(note) <= 500`),
    check("plan_change_requests_different_check", sql`from_plan_id <> to_plan_id`),
  ],
);

export const invoices = sqliteTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    number: text("number").notNull().unique(),
    /** "2026-11-01". */
    issuedOn: text("issued_on").notNull(),
    periodLabel: text("period_label").notNull(),
    description: text("description").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("USD"),
    status: text("status", { enum: INVOICE_STATUSES }).notNull(),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("invoices_org_idx").on(t.organizationId, t.issuedOn),
    check("invoices_status_check", oneOf("status", INVOICE_STATUSES)),
  ],
);
