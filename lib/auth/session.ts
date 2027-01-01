import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getIronSession } from "iron-session";
import { eq } from "drizzle-orm";
import { getDb, ensureDb, schema } from "@/lib/db";
import { assertAdmin, type SessionUser } from "./guards";
import { sessionPassword } from "./secret";

export type SessionData = { userId?: number };

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), {
    password: sessionPassword(),
    cookieName: "modo_toro_session",
    ttl: 60 * 60 * 24 * 30,
    cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" },
  });
}

/** The signed-in player. Cached for the request, so the layout and the page share one database lookup. */
export const currentUser = cache(async function currentUser(): Promise<SessionUser | null> {
  await ensureDb();
  const session = await getSession();
  if (!session.userId) return null;
  const [user] = await getDb()
    .select({ id: schema.users.id, username: schema.users.username, role: schema.users.role })
    .from(schema.users)
    .where(eq(schema.users.id, session.userId));
  return user ?? null;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  return assertAdmin(await requireUser());
}
