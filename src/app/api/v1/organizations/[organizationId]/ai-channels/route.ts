import { organizationChannels } from "@/backend/api/channels";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(organizationChannels);
