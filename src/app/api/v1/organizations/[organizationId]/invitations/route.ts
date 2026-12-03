import { invitationsCreate, invitationsList } from "@/backend/api/organizations";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(invitationsList);
export const POST = nextRoute(invitationsCreate);
