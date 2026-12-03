import { promptActivityList } from "@/backend/api/prompts";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(promptActivityList);
