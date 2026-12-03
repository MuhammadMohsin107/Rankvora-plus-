import "server-only";

/**
 * Billing for customers (backend plan 3.9, 7.2): subscription and limits, usage, invoices, and plan
 * change requests. Nothing here switches a plan or takes money; the operator decides requests.
 * Every response is built field by field, so internal cost values can never reach a customer.
 */
import { z } from "zod";

import { meter } from "@/shared/domain/billing/meter";
import { atomic, appliedClause, isUniqueViolation, prepare, raw } from "@/backend/db/atomic";
import { PLAN_IDS, type InvoiceStatus, type MinFrequency, type PlanChangeStatus, type PlanId, type SubscriptionStatus } from "@/backend/db/schema";
import { conflict, notFound, versionConflict } from "@/backend/http/errors";
import type { ApiContext } from "@/backend/http/handler";
import { newChangeId, newId } from "@/backend/core/ids";
import { activityStatement } from "@/backend/logs/activity";
import { notifyOperator } from "@/backend/mail/operator";
import { planChangeRequestMail } from "@/backend/mail/templates";
import { stillAuthorized, type OrgScope } from "@/backend/tenancy/guard";
import { boundedText, version } from "@/backend/core/validation";

/** Calendar month in UTC. */
export function periodOf(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/** The `count` periods ending with `period`, oldest first. */
export function periodsEndingAt(period: string, count: number): string[] {
  const [year, month] = period.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => periodOf(new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1))));
}

const iso = (time: number | null) => (time === null ? null : new Date(time).toISOString());

type PlanLimits = { websites: number; activePrompts: number; members: number; aiRequests: number; minFrequency: MinFrequency; retentionMonths: number };
type PlanRow = { id: PlanId; name: string; priceCents: number; limits: string };

/** Only the columns customers may see. `internal` is never selected. */
const PLAN_SELECT = `select id as id, name as name, price_cents as priceCents, limits as limits from plans`;

const toPlan = (row: PlanRow) => ({ id: row.id, name: row.name, priceCents: row.priceCents, limits: JSON.parse(row.limits) as PlanLimits });

export async function listPlans(context: ApiContext) {
  const { results } = await prepare(context.d1, raw(`${PLAN_SELECT} where status = 'available' order by sort`)).all<PlanRow>();
  return results.map(toPlan);
}

type CountsRow = {
  maxWebsites: number;
  maxMembers: number;
  maxActivePrompts: number;
  monthlyAiRequests: number;
  minFrequency: MinFrequency;
  retentionMonths: number;
  websites: number;
  members: number;
  pendingInvitations: number;
  activePrompts: number;
  aiUsed: number;
  aiReserved: number;
};

/** Current limits and use of one organization, for a UTC month. */
async function organizationUse(context: ApiContext, organizationId: string, period: string): Promise<CountsRow> {
  const row = await prepare(
    context.d1,
    raw(
      `select e.max_websites as maxWebsites, e.max_members as maxMembers, e.max_active_prompts as maxActivePrompts,
              e.monthly_ai_requests as monthlyAiRequests, e.min_frequency as minFrequency, e.retention_months as retentionMonths,
              (select count(*) from websites w where w.organization_id = e.organization_id and w.status <> 'removed') as websites,
              (select count(*) from organization_members m where m.organization_id = e.organization_id and m.status = 'active') as members,
              (select count(*) from invitations i where i.organization_id = e.organization_id and i.status = 'pending' and i.expires_at > ?) as pendingInvitations,
              (select count(*) from prompts p join websites pw on pw.id = p.website_id
                where p.organization_id = e.organization_id and p.status = 'active' and pw.status <> 'removed') as activePrompts,
              (select coalesce(sum(l.quantity), 0) from usage_ledger l
                where l.organization_id = e.organization_id and l.metric = 'ai_request' and l.period = ?) as aiUsed,
              (select coalesce(sum(r.quantity - r.consumed), 0) from usage_reservations r
                where r.organization_id = e.organization_id and r.metric = 'ai_request' and r.period = ? and r.status = 'open') as aiReserved
         from organization_entitlements e where e.organization_id = ?`,
      context.now,
      period,
      period,
      organizationId,
    ),
  ).first<CountsRow>();
  if (!row) throw notFound();
  return row;
}

const metersOf = (row: CountsRow) => ({
  aiRequests: { ...meter(row.aiUsed + row.aiReserved, row.monthlyAiRequests), reserved: row.aiReserved },
  websites: meter(row.websites, row.maxWebsites),
  activePrompts: meter(row.activePrompts, row.maxActivePrompts),
  members: { ...meter(row.members + row.pendingInvitations, row.maxMembers), pendingInvitations: row.pendingInvitations },
});

/* ───────── Plan change requests ───────── */

export const planChangeSchema = z.strictObject({
  planId: z.enum(PLAN_IDS, { error: "Choose a plan." }),
  note: boundedText("Note", 1, 500, "multiple").nullish(),
});

export const cancelPlanChangeSchema = z.strictObject({ version });

type RequestRow = {
  id: string;
  fromPlanId: PlanId;
  toPlanId: PlanId;
  note: string | null;
  status: PlanChangeStatus;
  requestedByName: string;
  decisionNote: string | null;
  decidedAt: number | null;
  effectiveAt: number | null;
  appliedAt: number | null;
  version: number;
  createdAt: number;
};

const REQUEST_SELECT = `select id as id, from_plan_id as fromPlanId, to_plan_id as toPlanId, note as note, status as status,
    requested_by_name as requestedByName, decision_note as decisionNote, decided_at as decidedAt, effective_at as effectiveAt,
    applied_at as appliedAt, version as version, created_at as createdAt
  from plan_change_requests`;

const toRequest = (row: RequestRow) => ({
  ...row,
  decidedAt: iso(row.decidedAt),
  effectiveAt: iso(row.effectiveAt),
  appliedAt: iso(row.appliedAt),
  createdAt: new Date(row.createdAt).toISOString(),
});

/** What would be above the limits of a smaller plan. Nothing is deleted; new use would be refused. */
export function overLimit(use: { websites: number; activePrompts: number; members: number }, limits: PlanLimits) {
  return (["websites", "activePrompts", "members"] as const)
    .filter((key) => use[key] > limits[key])
    .map((key) => ({ meter: key, used: use[key], limit: limits[key] }));
}

export async function listPlanChanges(context: ApiContext, scope: OrgScope) {
  const [{ results }, plans, use] = await Promise.all([
    prepare(context.d1, raw(`${REQUEST_SELECT} where organization_id = ? order by created_at desc, id desc limit 100`, scope.organizationId)).all<RequestRow>(),
    listPlans(context),
    organizationUse(context, scope.organizationId, periodOf(context.now)),
  ]);
  const current = { websites: use.websites, activePrompts: use.activePrompts, members: use.members + use.pendingInvitations };
  return results.map((row) => {
    const target = plans.find((plan) => plan.id === row.toPlanId);
    const open = row.status === "pending" || row.status === "approved";
    return { ...toRequest(row), overLimit: open && target ? overLimit(current, target.limits) : [] };
  });
}

async function openRequest(context: ApiContext, organizationId: string) {
  const row = await prepare(context.d1, raw(`${REQUEST_SELECT} where organization_id = ? and status in ('pending', 'approved') limit 1`, organizationId)).first<RequestRow>();
  return row ? toRequest(row) : null;
}

export async function requestPlanChange(context: ApiContext, scope: OrgScope, input: z.output<typeof planChangeSchema>) {
  const subscription = await currentSubscription(context, scope.organizationId);
  if (subscription.planId === input.planId) throw conflict("already_current", "This is already your plan.");
  const id = newId("pcr");
  const changeId = newChangeId();
  const actor = stillAuthorized(scope);
  let inserted: number;
  try {
    [inserted] = await atomic(context.d1, [
      raw(
        `insert into plan_change_requests (id, organization_id, from_plan_id, to_plan_id, note, status, requested_by_user_id, requested_by_name, version, change_id, created_at, updated_at)
         select ?, ?, s.plan_id, p.id, ?, 'pending', ?, ?, 1, ?, ?, ?
           from organization_subscriptions s join plans p on p.id = ? and p.status = 'available'
          where s.organization_id = ? and s.status <> 'ended' and s.plan_id <> p.id and ${actor.sql}`,
        id,
        scope.organizationId,
        input.note ?? null,
        scope.userId,
        scope.userName,
        changeId,
        context.now,
        context.now,
        input.planId,
        scope.organizationId,
        ...actor.params,
      ),
      activityStatement(
        { organizationId: scope.organizationId, actorUserId: scope.userId, actorName: scope.userName, action: "billing.plan_change_requested", targetType: "plan_change_request", targetId: id, metadata: { toPlanId: input.planId }, requestId: context.requestId, at: context.now },
        appliedClause({ table: "plan_change_requests", id, changeId }),
      ),
    ]);
  } catch (error) {
    if (isUniqueViolation(error, "plan_change_requests.organization_id")) throw conflict("request_open", "There is already an open plan request. Cancel it first.");
    throw error;
  }
  if (inserted === 0) throw conflict("plan_unavailable", "This plan cannot be requested right now. Reload and try again.");
  context.commit();
  const row = (await prepare(context.d1, raw(`${REQUEST_SELECT} where id = ?`, id)).first<RequestRow>()) as RequestRow;
  await notifyOperator(context, (to) =>
    planChangeRequestMail({ to, reference: id, organizationName: scope.organizationName, requestedBy: scope.userName, fromPlan: row.fromPlanId, toPlan: row.toPlanId }),
  );
  return toRequest(row);
}

export async function cancelPlanChange(context: ApiContext, scope: OrgScope, requestId: string, input: z.output<typeof cancelPlanChangeSchema>) {
  const existing = await prepare(context.d1, raw(`${REQUEST_SELECT} where id = ? and organization_id = ?`, requestId, scope.organizationId)).first<RequestRow>();
  if (!existing) throw notFound();
  if (existing.status !== "pending") throw conflict("not_pending", "Only a pending request can be cancelled.");
  const changeId = newChangeId();
  const actor = stillAuthorized(scope);
  const [updated] = await atomic(context.d1, [
    raw(
      `update plan_change_requests set status = 'cancelled', version = version + 1, change_id = ?, updated_at = ?
        where id = ? and organization_id = ? and status = 'pending' and version = ? and ${actor.sql}`,
      changeId,
      context.now,
      requestId,
      scope.organizationId,
      input.version,
      ...actor.params,
    ),
    activityStatement(
      { organizationId: scope.organizationId, actorUserId: scope.userId, actorName: scope.userName, action: "billing.plan_change_cancelled", targetType: "plan_change_request", targetId: requestId, requestId: context.requestId, at: context.now },
      appliedClause({ table: "plan_change_requests", id: requestId, changeId }),
    ),
  ]);
  if (updated === 0) throw versionConflict();
  const row = await prepare(context.d1, raw(`${REQUEST_SELECT} where id = ?`, requestId)).first<RequestRow>();
  return toRequest(row as RequestRow);
}

/* ───────── Overview, usage and invoices ───────── */

type SubscriptionRow = { planId: PlanId; planName: string; status: SubscriptionStatus; startsAt: number; priceCents: number };

async function currentSubscription(context: ApiContext, organizationId: string): Promise<SubscriptionRow> {
  const row = await prepare(
    context.d1,
    raw(
      `select s.plan_id as planId, p.name as planName, s.status as status, s.starts_at as startsAt, p.price_cents as priceCents
         from organization_subscriptions s join plans p on p.id = s.plan_id
        where s.organization_id = ? and s.status <> 'ended'`,
      organizationId,
    ),
  ).first<SubscriptionRow>();
  if (!row) throw notFound();
  return row;
}

export async function getBilling(context: ApiContext, scope: OrgScope) {
  const period = periodOf(context.now);
  const [subscription, use, request] = await Promise.all([
    currentSubscription(context, scope.organizationId),
    organizationUse(context, scope.organizationId, period),
    openRequest(context, scope.organizationId),
  ]);
  return {
    subscription: { ...subscription, startsAt: new Date(subscription.startsAt).toISOString() },
    entitlements: {
      websites: use.maxWebsites,
      members: use.maxMembers,
      activePrompts: use.maxActivePrompts,
      aiRequestsPerMonth: use.monthlyAiRequests,
      minFrequency: use.minFrequency,
      retentionMonths: use.retentionMonths,
    },
    period,
    meters: metersOf(use),
    openRequest: request,
  };
}

export const usageQuerySchema = z.object({
  period: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use a month like 2026-11.")
    .optional(),
});

export async function getUsage(context: ApiContext, scope: OrgScope, query: z.output<typeof usageQuerySchema>) {
  const period = query.period ?? periodOf(context.now);
  const months = periodsEndingAt(period, 6);
  const [use, websites, history] = await Promise.all([
    organizationUse(context, scope.organizationId, period),
    prepare(
      context.d1,
      raw(
        `select w.id as websiteId, w.name as name,
                (select coalesce(sum(l.quantity), 0) from usage_ledger l
                  where l.organization_id = w.organization_id and l.website_id = w.id and l.metric = 'ai_request' and l.period = ?) as aiRequests,
                (select count(*) from prompts p where p.website_id = w.id and p.status = 'active') as activePrompts
           from websites w where w.organization_id = ? and w.status <> 'removed' order by w.name collate nocase, w.id`,
        period,
        scope.organizationId,
      ),
    ).all<{ websiteId: string; name: string; aiRequests: number; activePrompts: number }>(),
    prepare(
      context.d1,
      raw(
        `select period as period, sum(quantity) as aiRequests from usage_ledger
          where organization_id = ? and metric = 'ai_request' and period in (select value from json_each(?)) group by period`,
        scope.organizationId,
        JSON.stringify(months),
      ),
    ).all<{ period: string; aiRequests: number }>(),
  ]);
  return {
    period,
    meters: metersOf(use),
    websites: websites.results,
    // null means nothing was recorded that month, which is not the same as zero.
    history: months.map((month) => ({ period: month, aiRequests: history.results.find((row) => row.period === month)?.aiRequests ?? null })),
  };
}

export async function listInvoices(context: ApiContext, scope: OrgScope) {
  const { results } = await prepare(
    context.d1,
    raw(
      `select id as id, number as number, issued_on as issuedOn, period_label as periodLabel, description as description,
              amount_cents as amountCents, currency as currency, status as status, note as note
         from invoices where organization_id = ? order by issued_on desc, number desc limit 200`,
      scope.organizationId,
    ),
  ).all<{ id: string; number: string; issuedOn: string; periodLabel: string; description: string; amountCents: number; currency: string; status: InvoiceStatus; note: string | null }>();
  return results;
}
