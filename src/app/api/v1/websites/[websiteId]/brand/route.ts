import { brandGet, brandSave } from "@/backend/api/brand";
import { nextRoute } from "@/backend/next/route";

export const GET = nextRoute(brandGet);
export const POST = nextRoute(brandSave);
