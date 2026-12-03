import { factsCreate, factsList } from "@/backend/api/brand";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(factsList);
export const POST = nextRoute(factsCreate);
