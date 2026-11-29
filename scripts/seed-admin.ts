import { config } from "dotenv";
config({ path: [".env.local", ".env"], quiet: true });
import { eq } from "drizzle-orm";
import { getDb, ensureDb, schema } from "../lib/db";
import { hashPassword } from "../lib/auth/password";
import { normalizeUsername } from "../lib/auth/players";

async function main() {
  const dbUrl = process.env.DATABASE_URL ?? "";
  if (!process.env.ADMIN_USERNAME || !dbUrl || dbUrl === "[SENSITIVE]") {
    console.log("seed-admin: no admin or database settings here, skipping");
    process.exit(0);
  }
  const username = normalizeUsername(process.env.ADMIN_USERNAME ?? "");
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (password.length < 4) throw new Error("ADMIN_PASSWORD must be at least 4 characters");
  await ensureDb();
  const db = getDb();
  const passwordHash = await hashPassword(password);
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  if (existing) {
    await db.update(schema.users).set({ passwordHash, role: "admin" }).where(eq(schema.users.id, existing.id));
    console.log(`Updated admin "${username}"`);
  } else {
    await db.insert(schema.users).values({ username, passwordHash, role: "admin" });
    console.log(`Created admin "${username}"`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
