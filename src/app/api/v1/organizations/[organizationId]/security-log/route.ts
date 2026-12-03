import { organizationSecurityLog } from "@/backend/api/organizations";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(organizationSecurityLog);
