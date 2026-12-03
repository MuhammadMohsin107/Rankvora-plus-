import { competitorsCreate, competitorsList } from "@/backend/api/catalog";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(competitorsList);
export const POST = nextRoute(competitorsCreate);
