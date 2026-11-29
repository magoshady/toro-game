"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { createPlayer, resetPassword } from "@/lib/auth/players";

type State = { error?: string; ok?: string } | undefined;

export async function createPlayerAction(_prev: State, form: FormData): Promise<State> {
  const admin = await requireAdmin();
  try {
    const u = await createPlayer(getDb(), admin.id, String(form.get("username") ?? ""), String(form.get("password") ?? ""));
    revalidatePath("/admin/players");
    return { ok: `Created ${u.username}` };
  } catch (e) {
    const msg = (e as Error).message;
    return { error: /unique|duplicate/i.test(msg) ? "That username is taken." : msg };
  }
}

export async function resetPasswordAction(_prev: State, form: FormData): Promise<State> {
  const admin = await requireAdmin();
  try {
    await resetPassword(getDb(), admin.id, Number(form.get("userId")), String(form.get("password") ?? ""));
    return { ok: "Password reset" };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
