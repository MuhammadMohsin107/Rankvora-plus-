import { websiteActivityList } from "@/backend/api/websites";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(websiteActivityList);
