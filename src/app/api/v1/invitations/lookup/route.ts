import { invitationLookup } from "@/backend/api/organizations";
import { nextRoute } from "@/backend/next/route";

/** POST, so the token stays out of URLs and logs. */
export const POST = nextRoute(invitationLookup);
