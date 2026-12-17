// Runs at the end of the Vercel build (after next build succeeds): creates/updates tables, then makes sure the admin exists.
// Vercel's "Sensitive" env vars can't be pulled locally, so this is the reliable place to do it.
import { config } from "dotenv";
config({ path: [".env.local", ".env"], quiet: true });
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import ws from "ws";

async function main() {
  // Preview builds share the production database: only production builds may change it.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    console.log(`migrate: ${process.env.VERCEL_ENV} build, skipping (only production builds migrate)`);
    return;
  }
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "";
  if (!url || url.startsWith("pglite:") || url === "[SENSITIVE]") {
    console.log("migrate: no remote DATABASE_URL here, skipping");
    return;
  }
  neonConfig.webSocketConstructor = ws;
  const pool = new Pool({ connectionString: url });
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  await pool.end();
  console.log("migrate: database is up to date");
}

main().catch((e) => {
  console.error("migrate failed:", e.message);
  process.exit(1);
});
