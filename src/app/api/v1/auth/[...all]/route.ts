import { connection } from "next/server";

import { handleAuthRequest } from "@/backend/auth/endpoint";
import { databaseUnavailable, resolveDeps } from "@/backend/next/route";

/** Better Auth: sign-up, sign-in, verification, password reset, sessions, two-factor, account deletion. */
async function handle(request: Request): Promise<Response> {
  await connection();
  const deps = await resolveDeps();
  return deps ? handleAuthRequest(request, deps) : databaseUnavailable();
}

export const GET = handle;
export const POST = handle;
