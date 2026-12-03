import { memberRemove, memberUpdate } from "@/backend/api/organizations";
import { nextRoute } from "@/backend/next/route";

export const PATCH = nextRoute(memberUpdate);
export const DELETE = nextRoute(memberRemove);
