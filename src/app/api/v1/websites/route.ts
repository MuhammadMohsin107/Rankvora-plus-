import { websitesCreate, websitesList } from "@/backend/api/websites";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(websitesList);
export const POST = nextRoute(websitesCreate);
