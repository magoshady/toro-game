import { and, eq, isNull } from "drizzle-orm";
import { schema } from "@/lib/db";
import { originalToJpeg } from "@/lib/judge/decode";
import { extractFrames, probeVideo } from "@/lib/judge/video";
import { attachToIdentity, decide, existingLabels, refreshIdentity, type PipelineDeps } from "./pipeline";
import type { JudgeOutcome, JudgeResult } from "@/lib/judge/ai";
import { HELD_FLAG, HELD_REASON, shouldHold } from "./tamper";

const AI_FLAGS = new Set(["ai_ambiguous", "ai_unmatched_group"]);

/**
 * Makes the call on everything still waiting (photos held for the admin's check are left for the admin):
 * - submissions the AI left undecided (old "unsure" verdicts, judge outages) are judged again and settled;
 * - groups still waiting are awarded to their earliest photo.
 */
export async function rejudgeWaiting(deps: PipelineDeps): Promise<{ rejudged: number; stillWaiting: number; groupsSettled: number }> {
  const { db } = deps;
  const waiting = await db.select().from(schema.submissions)
    .where(and(eq(schema.submissions.status, "pending"), isNull(schema.submissions.identityId)));

  let rejudged = 0;
  let stillWaiting = 0;
  for (const s of waiting) {
    if ((s.flags ?? []).includes(HELD_FLAG)) continue;
    let outcome: JudgeOutcome<JudgeResult>;
    try {
      const labels = await existingLabels(db);
      if (s.media === "video") {
        if (!deps.videoSource || !deps.judgeVideo) throw new Error("video support not configured");
        const src = await deps.videoSource(s.originalUrl);
        const probe = await probeVideo(src);
        outcome = (await deps.judgeVideo(await extractFrames(src, probe.durationS), labels)) as JudgeOutcome<JudgeResult>;
      } else {
        // The stored preview is the exact JPEG the AI saw first time; fall back to decoding the original.
        const jpeg = s.previewUrl !== s.originalUrl
          ? await deps.fetchBlob(s.previewUrl)
          : await originalToJpeg(await deps.fetchBlob(s.originalUrl));
        if (!jpeg) throw new Error("unreadable");
        outcome = await deps.judge(jpeg, labels);
      }
    } catch {
      stillWaiting++;
      continue;
    }
    const metaFlags = (s.flags ?? []).filter((f) => !AI_FLAGS.has(f));
    const d = decide(outcome, await existingLabels(db), metaFlags);
    if (d.status === "pending") { stillWaiting++; continue; }
    if (d.status === "accepted" && shouldHold(d.flags, s.metadata)) {
      await db.update(schema.submissions)
        .set({ reason: HELD_REASON, aiResult: d.aiResult ?? s.aiResult, flags: [...d.flags, HELD_FLAG], points: d.points ?? null })
        .where(eq(schema.submissions.id, s.id));
      rejudged++;
      continue;
    }
    await db.transaction(async (tx) => {
      await tx.update(schema.submissions)
        .set({ status: d.status, reason: d.reason, aiResult: d.aiResult ?? s.aiResult, flags: d.flags, points: d.points ?? null })
        .where(eq(schema.submissions.id, s.id));
      if (d.attach) await attachToIdentity(tx, s.id, d.attach);
    });
    rejudged++;
  }

  const pendingGroups = await db.select({ id: schema.identities.id }).from(schema.identities).where(eq(schema.identities.status, "pending"));
  let groupsSettled = 0;
  for (const g of pendingGroups) {
    // A tie or a camera-roll/game-camera clash stays with the admin.
    if ((await db.transaction((tx) => refreshIdentity(tx, g.id))) === "awarded") groupsSettled++;
  }
  return { rejudged, stillWaiting, groupsSettled };
}
