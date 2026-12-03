import { domainRetire } from "@/backend/api/websites";
import { nextRoute } from "@/backend/next/route";

export const DELETE = nextRoute(domainRetire);
