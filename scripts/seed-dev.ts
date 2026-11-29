// Local dev only: seeds a few players so screens can be checked.
import { config } from "dotenv";
config({ path: ".env.local" });
import { eq } from "drizzle-orm";
import { getDb, ensureDb, schema } from "../lib/db";
import { hashPassword } from "../lib/auth/password";

async function main() {
  await ensureDb();
  const db = getDb();
  for (const [username, role] of [[process.env.ADMIN_USERNAME!, "admin"], ["mate", "player"]] as const) {
    const [u] = await db.select().from(schema.users).where(eq(schema.users.username, username));
    if (!u) await db.insert(schema.users).values({ username, role, passwordHash: await hashPassword(process.env.ADMIN_PASSWORD!) });
  }
  console.log("seeded");
  process.exit(0);
}
main();
