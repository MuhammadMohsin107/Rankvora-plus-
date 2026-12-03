import { invitationResend } from "@/backend/api/organizations";
import { nextRoute } from "@/backend/next/route";

export const POST = nextRoute(invitationResend);
