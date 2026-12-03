import { groupsCreate, groupsList } from "@/backend/api/prompts";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(groupsList);
export const POST = nextRoute(groupsCreate);
