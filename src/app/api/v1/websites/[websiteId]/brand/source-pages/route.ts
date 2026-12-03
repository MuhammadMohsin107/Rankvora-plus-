import { sourcePagesAdd, sourcePagesList } from "@/backend/api/brand";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(sourcePagesList);
export const POST = nextRoute(sourcePagesAdd);
