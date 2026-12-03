import { websiteChannelsGet, websiteChannelsSet } from "@/backend/api/channels";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(websiteChannelsGet);
export const PUT = nextRoute(websiteChannelsSet);
