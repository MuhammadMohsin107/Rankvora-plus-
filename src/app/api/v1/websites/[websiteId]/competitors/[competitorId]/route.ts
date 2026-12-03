import { competitorRemove, competitorUpdate } from "@/backend/api/catalog";
import { nextRoute } from "@/backend/next/route";

export const PATCH = nextRoute(competitorUpdate);
export const DELETE = nextRoute(competitorRemove);
