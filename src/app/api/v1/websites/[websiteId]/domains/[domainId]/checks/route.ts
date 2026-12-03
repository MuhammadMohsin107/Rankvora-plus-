import { domainCheck, domainChecksList } from "@/backend/api/websites";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(domainChecksList);
export const POST = nextRoute(domainCheck);
