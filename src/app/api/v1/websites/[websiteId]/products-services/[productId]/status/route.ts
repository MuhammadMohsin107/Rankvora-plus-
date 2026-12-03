import { productStatus } from "@/backend/api/catalog";
import { nextRoute } from "@/backend/next/route";

export const POST = nextRoute(productStatus);
