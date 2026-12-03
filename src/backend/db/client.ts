import "server-only";

import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";

import * as schema from "@/backend/db/schema";

export type Db = DrizzleD1Database<typeof schema>;

/** Cheap: create one per request. */
export function createDb(d1: D1Database): Db {
  return drizzle(d1, { schema });
}
