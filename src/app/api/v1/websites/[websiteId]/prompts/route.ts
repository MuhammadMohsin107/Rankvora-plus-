import { promptsCreate, promptsList } from "@/backend/api/prompts";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(promptsList);
export const POST = nextRoute(promptsCreate);
