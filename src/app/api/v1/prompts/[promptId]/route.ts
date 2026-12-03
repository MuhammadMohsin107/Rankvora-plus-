import { promptGet, promptUpdate } from "@/backend/api/prompts";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(promptGet);
export const PATCH = nextRoute(promptUpdate);
