import { promptStatus } from "@/backend/api/prompts";
import { nextRoute } from "@/backend/next/route";

export const POST = nextRoute(promptStatus);
