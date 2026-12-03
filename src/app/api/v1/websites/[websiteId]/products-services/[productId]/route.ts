import { productRemove, productUpdate } from "@/backend/api/catalog";
import { nextRoute } from "@/backend/next/route";

export const PATCH = nextRoute(productUpdate);
export const DELETE = nextRoute(productRemove);
