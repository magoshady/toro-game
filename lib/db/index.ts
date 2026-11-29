import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import ws from "ws";
import * as schema from "./schema";

neonConfig.webSocketConstructor = ws;

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

let instance: DB | null = null;
let override: DB | null = null;

/** Database handle. Tests call setDb() with a PGlite instance. */
export function getDb(): DB {
  if (override) return override;
  if (!instance) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    instance = drizzle(new Pool({ connectionString: url }), { schema }) as unknown as DB;
  }
  return instance;
}

export function setDb(db: DB | null) {
  override = db;
}

export { schema };
