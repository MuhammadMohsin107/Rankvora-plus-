import { factRemove, factUpdate } from "@/backend/api/brand";
import { nextRoute } from "@/backend/next/route";

export const PATCH = nextRoute(factUpdate);
export const DELETE = nextRoute(factRemove);
