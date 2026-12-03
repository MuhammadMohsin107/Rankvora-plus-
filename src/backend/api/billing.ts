import "server-only";

/** Endpoints under /api/v1/organizations/:organizationId for billing, usage and invoices. */
import { apiHandler } from "@/backend/http/handler";
import {
  cancelPlanChange,
  cancelPlanChangeSchema,
  getBilling,
  getUsage,
  listInvoices,
  listPlanChanges,
  listPlans,
  planChangeSchema,
  requestPlanChange,
  usageQuerySchema,
} from "@/backend/modules/billing/service";
import { requireOrganization } from "@/backend/tenancy/guard";

export const billingGet = apiHandler({ name: "billing.get" }, async (context) => {
  const scope = await requireOrganization(context, context.params.organizationId, "billing.read");
  return { data: await getBilling(context, scope) };
});

export const billingPlans = apiHandler({ name: "billing.plans" }, async (context) => {
  await requireOrganization(context, context.params.organizationId, "billing.read");
  return { data: await listPlans(context) };
});

export const usageGet = apiHandler({ name: "billing.usage" }, async (context) => {
  const scope = await requireOrganization(context, context.params.organizationId, "usage.read");
  return { data: await getUsage(context, scope, context.query(usageQuerySchema)) };
});

export const invoicesList = apiHandler({ name: "billing.invoices" }, async (context) => {
  const scope = await requireOrganization(context, context.params.organizationId, "billing.read");
  return { data: await listInvoices(context, scope) };
});

export const planChangesList = apiHandler({ name: "billing.plan_changes" }, async (context) => {
  const scope = await requireOrganization(context, context.params.organizationId, "billing.read");
  return { data: await listPlanChanges(context, scope) };
});

export const planChangeCreate = apiHandler({ name: "billing.plan_change_request", idempotent: true }, async (context) => {
  const scope = await requireOrganization(context, context.params.organizationId, "billing.manage");
  return { status: 201, data: await requestPlanChange(context, scope, context.body(planChangeSchema)) };
});

export const planChangeCancel = apiHandler({ name: "billing.plan_change_cancel" }, async (context) => {
  const scope = await requireOrganization(context, context.params.organizationId, "billing.manage");
  return { data: await cancelPlanChange(context, scope, context.params.requestId, context.body(cancelPlanChangeSchema)) };
});
