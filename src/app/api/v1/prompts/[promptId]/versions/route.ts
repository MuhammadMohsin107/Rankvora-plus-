import { versionsCreate, versionsList } from "@/backend/api/prompts";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(versionsList);
export const POST = nextRoute(versionsCreate);
