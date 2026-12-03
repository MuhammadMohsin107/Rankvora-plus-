import { websiteGet, websiteRemove, websiteUpdate } from "@/backend/api/websites";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(websiteGet);
export const PATCH = nextRoute(websiteUpdate);
export const DELETE = nextRoute(websiteRemove);
