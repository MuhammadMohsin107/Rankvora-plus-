import { factSourceRemove } from "@/backend/api/brand";
import { nextRoute } from "@/backend/next/route";

export const DELETE = nextRoute(factSourceRemove);
