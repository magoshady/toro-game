import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import ws from "ws";
import * as schema from "./schema";

neonConfig.webSocketConstructor = ws;

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

let instance: DB | null = null;
let override: DB | null = null;
const g = globalThis as unknown as { __toroLocalDb?: Promise<DB> };

/** Local development only: DATABASE_URL=pglite:./.pglite runs an embedded Postgres. */
async function localDb(dir: string): Promise<DB> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const db = drizzlePglite(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db as unknown as DB;
}

/** Call once before handling a request when running against the local embedded DB. */
export async function ensureDb(): Promise<void> {
  const url = process.env.DATABASE_URL ?? "";
  if (override || instance || !url.startsWith("pglite:")) return;
  g.__toroLocalDb ??= localDb(url.slice("pglite:".length));
  instance = await g.__toroLocalDb;
}

/** Database handle. Tests call setDb() with a PGlite instance. */
export function getDb(): DB {
  if (override) return override;
  if (!instance) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    if (url.startsWith("pglite:")) throw new Error("Local DB not initialised: call ensureDb() first");
    instance = drizzle(new Pool({ connectionString: url }), { schema }) as unknown as DB;
  }
  return instance;
}

export function setDb(db: DB | null) {
  override = db;
}

export { schema };
