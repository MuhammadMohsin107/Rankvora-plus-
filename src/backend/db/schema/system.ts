/** Activity history, security audit trail and request de-duplication. The two logs are append-only (triggers). */
import { check, foreignKey, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { createdAt, instant, oneOf } from "./columns";
import { organizations } from "./organizations";
import { websites } from "./websites";

export const ACTOR_TYPES = ["user", "system"] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];

export const SUPPORT_TOPICS = ["question", "problem", "feature_request", "billing"] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export const SECURITY_OUTCOMES = ["success", "failure", "denied"] as const;
export type SecurityOutcome = (typeof SECURITY_OUTCOMES)[number];

export const IDEMPOTENCY_STATUSES = ["in_progress", "completed"] as const;

/** What happened to the customer's data, shown to members of the organization. */
export const activityLogs = sqliteTable(
  "activity_logs",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id),
    websiteId: text("website_id"),
    actorType: text("actor_type", { enum: ACTOR_TYPES }).notNull(),
    /** No foreign key: history survives account deletion. */
    actorUserId: text("actor_user_id"),
    actorName: text("actor_name"),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    /** JSON object. Never secrets, tokens or message bodies. */
    metadata: text("metadata"),
    requestId: text("request_id"),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({ columns: [t.websiteId, t.organizationId], foreignColumns: [websites.id, websites.organizationId], name: "activity_logs_website_fk" }),
    index("activity_logs_org_idx").on(t.organizationId, t.createdAt, t.id),
    index("activity_logs_website_idx").on(t.websiteId, t.createdAt, t.id),
    check("activity_logs_actor_check", oneOf("actor_type", ACTOR_TYPES)),
  ],
);

/** Sign-ins, permission denials, role changes. */
export const securityAuditLogs = sqliteTable(
  "security_audit_logs",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id"),
    userId: text("user_id"),
    event: text("event").notNull(),
    outcome: text("outcome", { enum: SECURITY_OUTCOMES }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    metadata: text("metadata"),
    requestId: text("request_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("security_audit_logs_org_idx").on(t.organizationId, t.createdAt, t.id),
    index("security_audit_logs_user_idx").on(t.userId, t.createdAt),
    check("security_audit_logs_outcome_check", oneOf("outcome", SECURITY_OUTCOMES)),
  ],
);

export const idempotencyRecords = sqliteTable(
  "idempotency_records",
  {
    userId: text("user_id").notNull(),
    /** Method and path, so one key cannot replay a different operation. */
    route: text("route").notNull(),
    key: text("key").notNull(),
    requestHash: text("request_hash").notNull(),
    status: text("status", { enum: IDEMPOTENCY_STATUSES }).notNull(),
    responseStatus: integer("response_status"),
    responseBody: text("response_body"),
    expiresAt: instant("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("idempotency_records_uq").on(t.userId, t.route, t.key), index("idempotency_records_expiry_idx").on(t.expiresAt)],
);

/**
 * Append-only rows can be deleted only while a grant for their organization exists. A purge job creates
 * the grant, deletes and removes the grant in one batch; nothing else creates one.
 */
export const purgeGrants = sqliteTable("purge_grants", {
  id: text("id").primaryKey(),
  /** "platform" covers rows that belong to no organization. */
  organizationId: text("organization_id").notNull(),
  websiteId: text("website_id"),
  scope: text("scope").notNull(),
  reason: text("reason").notNull(),
  createdAt: createdAt(),
});

/** Messages from the help form. Stored first, then emailed to the operator. */
export const supportRequests = sqliteTable(
  "support_requests",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    topic: text("topic", { enum: SUPPORT_TOPICS }).notNull(),
    message: text("message").notNull(),
    status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [
    index("support_requests_user_idx").on(t.userId, t.createdAt),
    check("support_requests_topic_check", oneOf("topic", SUPPORT_TOPICS)),
    check("support_requests_status_check", oneOf("status", ["open", "closed"])),
  ],
);
