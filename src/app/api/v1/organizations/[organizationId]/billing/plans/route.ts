import { billingPlans } from "@/backend/api/billing";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(billingPlans);
