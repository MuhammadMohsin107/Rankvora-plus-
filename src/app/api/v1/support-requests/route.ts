import { supportCreate } from "@/backend/api/support";
import { nextRoute } from "@/backend/next/route";

export const POST = nextRoute(supportCreate);
