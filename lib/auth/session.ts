import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getIronSession } from "iron-session";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { assertAdmin, type SessionUser } from "./guards";

export type SessionData = { userId?: number };

export function sessionPassword() {
  const pw = process.env.SESSION_SECRET;
  if (!pw || pw.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return pw;
}

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), {
    password: sessionPassword(),
    cookieName: "modo_toro_session",
    ttl: 60 * 60 * 24 * 30,
    cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" },
  });
}

export async function currentUser(): Promise<SessionUser | null> {
  const session = await getSession();
  if (!session.userId) return null;
  const [user] = await getDb()
    .select({ id: schema.users.id, username: schema.users.username, role: schema.users.role })
    .from(schema.users)
    .where(eq(schema.users.id, session.userId));
  return user ?? null;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  return assertAdmin(await requireUser());
}
