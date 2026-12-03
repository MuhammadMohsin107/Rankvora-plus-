import { verificationCheck } from "@/backend/api/websites";
import { nextRoute } from "@/backend/next/route";

export const POST = nextRoute(verificationCheck);
