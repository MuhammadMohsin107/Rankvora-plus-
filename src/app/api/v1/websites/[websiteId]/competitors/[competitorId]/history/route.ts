import { competitorHistoryList } from "@/backend/api/catalog";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(competitorHistoryList);
