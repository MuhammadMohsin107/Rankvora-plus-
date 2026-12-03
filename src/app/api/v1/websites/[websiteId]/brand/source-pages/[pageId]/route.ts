import { sourcePageRemove, sourcePageUpdate } from "@/backend/api/brand";
import { nextRoute } from "@/backend/next/route";

export const PATCH = nextRoute(sourcePageUpdate);
export const DELETE = nextRoute(sourcePageRemove);
