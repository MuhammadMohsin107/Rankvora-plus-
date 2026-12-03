import { planChangeCreate, planChangesList } from "@/backend/api/billing";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(planChangesList);
export const POST = nextRoute(planChangeCreate);
