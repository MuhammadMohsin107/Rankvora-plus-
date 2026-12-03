import { verificationStart } from "@/backend/api/websites";
import { nextRoute } from "@/backend/next/route";

export const POST = nextRoute(verificationStart);
