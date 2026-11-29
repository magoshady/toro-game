"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { createAppeal } from "@/lib/game/appeals";

export async function appealAction(_: { error?: string; ok?: string } | undefined, f: FormData) {
  const me = await requireUser();
  try {
    await createAppeal(getDb(), me, Number(f.get("submissionId")), String(f.get("message") ?? ""));
    revalidatePath("/photos");
    revalidatePath("/admin", "layout");
    return { ok: "Appeal sent to the admin." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
