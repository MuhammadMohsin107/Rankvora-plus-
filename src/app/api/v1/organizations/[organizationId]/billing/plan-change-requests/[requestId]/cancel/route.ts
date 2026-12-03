import { planChangeCancel } from "@/backend/api/billing";
import { nextRoute } from "@/backend/next/route";

export const POST = nextRoute(planChangeCancel);
