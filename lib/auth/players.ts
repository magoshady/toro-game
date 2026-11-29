import { eq } from "drizzle-orm";
import { schema, type DB } from "@/lib/db";
import { hashPassword, verifyPassword } from "./password";
import { writeAudit } from "@/lib/audit";

export function normalizeUsername(raw: string): string {
  const u = raw.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(u)) {
    throw new Error("Username must be 3–20 letters, numbers or underscores.");
  }
  return u;
}

function checkPassword(pw: string) {
  if (pw.length < 4) throw new Error("Password must be at least 4 characters.");
}

export async function createPlayer(db: DB, actorId: number, rawUsername: string, password: string, role: "player" | "admin" = "player") {
  const username = normalizeUsername(rawUsername);
  checkPassword(password);
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [user] = await tx.insert(schema.users).values({ username, passwordHash, role }).returning();
    await writeAudit(tx, { actorId, action: "create_player", target: `user:${user.id}`, after: { username, role } });
    return user;
  });
}

export async function resetPassword(db: DB, actorId: number, userId: number, password: string) {
  checkPassword(password);
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(schema.users).set({ passwordHash }).where(eq(schema.users.id, userId));
    await writeAudit(tx, { actorId, action: "reset_password", target: `user:${userId}` });
  });
}

export async function authenticate(db: DB, rawUsername: string, password: string) {
  const username = rawUsername.trim().toLowerCase();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.username, username));
  if (!user) return null;
  return (await verifyPassword(password, user.passwordHash)) ? user : null;
}
