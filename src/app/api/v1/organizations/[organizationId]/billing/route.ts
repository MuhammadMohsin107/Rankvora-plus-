import { billingGet } from "@/backend/api/billing";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(billingGet);
