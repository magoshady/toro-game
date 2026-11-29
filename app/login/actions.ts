"use server";

import { redirect } from "next/navigation";
import { getDb, ensureDb } from "@/lib/db";
import { authenticate } from "@/lib/auth/players";
import { getSession } from "@/lib/auth/session";

export async function login(_prev: { error?: string } | undefined, form: FormData) {
  await ensureDb();
  const user = await authenticate(getDb(), String(form.get("username") ?? ""), String(form.get("password") ?? ""));
  if (!user) return { error: "Wrong username or password" };
  const session = await getSession();
  session.userId = user.id;
  await session.save();
  redirect("/submit");
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
