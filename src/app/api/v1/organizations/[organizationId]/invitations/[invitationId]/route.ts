import { invitationRevoke } from "@/backend/api/organizations";
import { nextRoute } from "@/backend/next/route";

export const DELETE = nextRoute(invitationRevoke);
