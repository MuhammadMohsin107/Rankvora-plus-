import { organizationDelete, organizationGet, organizationUpdate } from "@/backend/api/organizations";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(organizationGet);
export const PATCH = nextRoute(organizationUpdate);
export const DELETE = nextRoute(organizationDelete);
