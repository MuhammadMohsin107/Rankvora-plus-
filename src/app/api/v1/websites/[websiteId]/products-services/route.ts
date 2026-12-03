import { productsCreate, productsList } from "@/backend/api/catalog";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(productsList);
export const POST = nextRoute(productsCreate);
