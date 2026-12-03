import { groupRemove, groupRename } from "@/backend/api/prompts";
import { nextRoute } from "@/backend/next/route";

export const PATCH = nextRoute(groupRename);
export const DELETE = nextRoute(groupRemove);
