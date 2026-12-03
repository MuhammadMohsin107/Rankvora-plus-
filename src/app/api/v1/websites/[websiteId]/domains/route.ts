import { domainsAdd, domainsList } from "@/backend/api/websites";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(domainsList);
export const POST = nextRoute(domainsAdd);
