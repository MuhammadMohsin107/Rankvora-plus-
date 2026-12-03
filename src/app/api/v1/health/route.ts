import { connection } from "next/server";

import { backendHealth } from "@/backend/api/health";
import { databaseUnavailable, resolveDeps } from "@/backend/next/route";

export async function GET() {
  await connection();
  const deps = await resolveDeps();
  return deps ? backendHealth(deps) : databaseUnavailable();
}
