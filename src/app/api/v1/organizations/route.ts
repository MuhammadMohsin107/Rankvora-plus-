import { organizationsCreate, organizationsList } from "@/backend/api/organizations";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(organizationsList);
export const POST = nextRoute(organizationsCreate);
