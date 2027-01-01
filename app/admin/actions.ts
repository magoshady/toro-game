"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import * as admin from "@/lib/admin/actions";
import type { IdentityKind } from "@/lib/db/schema";

export type ActionState = { error?: string; ok?: string } | undefined;

async function run(fn: () => Promise<unknown>, ok: string): Promise<ActionState> {
  try {
    await fn();
    revalidatePath("/admin", "layout");
    revalidatePath("/tally");
    return { ok };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

const num = (f: FormData, k: string) => Number(f.get(k));
const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** Optional points field: blank → undefined (keep the AI's score). */
const pts = (f: FormData) => (txt(f, "points") ? Number(txt(f, "points")) : undefined);
const kindOf = (f: FormData): IdentityKind => (txt(f, "kind") === "person" ? "person" : "thing");

export async function confirmWinnerAction(_: ActionState, f: FormData) {
  const me = await requireAdmin();
  return run(() => admin.confirmWinner(getDb(), me, num(f, "identityId"), num(f, "submissionId"), txt(f, "note") || undefined), "Point awarded");
}
export async function mergeAction(_: ActionState, f: FormData) {
  const me = await requireAdmin();
  return run(() => admin.mergeIdentities(getDb(), me, num(f, "keepId"), num(f, "mergeId")), "Groups merged");
}
export async function splitAction(_: ActionState, f: FormData) {
  const me = await requireAdmin();
  return run(() => admin.splitSubmission(getDb(), me, num(f, "submissionId")), "Moved to its own group");
}
export async function renameAction(_: ActionState, f: FormData) {
  const me = await requireAdmin();
  return run(() => admin.renameIdentity(getDb(), me, num(f, "identityId"), txt(f, "label")), "Renamed");
}
export async function overrideAction(_: ActionState, f: FormData) {
  const me = await requireAdmin();
  const decision = txt(f, "decision") === "accepted" ? "accepted" : "rejected";
  const label = txt(f, "label");
  return run(
    () => admin.overrideVerdict(getDb(), me, num(f, "submissionId"), decision, txt(f, "reason"), label ? { label, kind: kindOf(f) } : undefined, pts(f)),
    decision === "accepted" ? "Accepted" : "Rejected",
  );
}
export async function setPointsAction(_: ActionState, f: FormData) {
  const me = await requireAdmin();
  const points = pts(f);
  return run(() => {
    if (points == null) throw new Error("Pick how many points, 0 to 5");
    return admin.setPoints(getDb(), me, num(f, "submissionId"), points);
  }, "Points saved");
}
export async function revealAction(_: ActionState, f: FormData) {
  const me = await requireAdmin();
  return run(() => admin.revealResults(me, txt(f, "value") === "true"), "Saved");
}

export async function resolveAppealAction(_: ActionState, f: FormData) {
  const me = await requireAdmin();
  const { resolveAppeal } = await import("@/lib/game/appeals");
  const decision = txt(f, "decision") === "upheld" ? "upheld" : "denied";
  const label = txt(f, "label");
  return run(
    () => resolveAppeal(getDb(), me, num(f, "appealId"), decision, txt(f, "reply"), label ? { label, kind: kindOf(f) } : undefined, pts(f)),
    decision === "upheld" ? "Appeal upheld — points awarded" : "Appeal denied",
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function rejudgeAction(_: ActionState) {
  const me = await requireAdmin();
  const { rejudgeWaiting } = await import("@/lib/game/rejudge");
  const { judgePhoto, judgeVideo } = await import("@/lib/judge/ai");
  const { fetchBlob, presignedGet, blobSize } = await import("@/lib/blob");
  const { writeAudit } = await import("@/lib/audit");
  let summary = "";
  const res = await run(async () => {
    const r = await rejudgeWaiting({
      db: getDb(), fetchBlob, judge: (j, l) => judgePhoto(j, l), judgeVideo: (f, l) => judgeVideo(f, l),
      videoSource: (u) => presignedGet(u), videoSize: blobSize,
    });
    summary = `Judged ${r.rejudged}, settled ${r.groupsSettled} group(s)${r.stillWaiting ? `, ${r.stillWaiting} still waiting (judge unavailable — try again)` : ""}.`;
    await writeAudit(getDb(), { actorId: me.id, action: "rejudge_waiting", target: "submissions", after: r });
  }, "");
  return res?.error ? res : { ok: summary };
}
