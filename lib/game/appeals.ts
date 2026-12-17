import { and, eq } from "drizzle-orm";
import { schema, type DB } from "@/lib/db";
import { assertAdmin, type SessionUser } from "@/lib/auth/guards";
import { writeAudit } from "@/lib/audit";
import { photoOutcome } from "./outcome";
import { attachToIdentity, clampPoints, refreshIdentity } from "./pipeline";
import { isValidPoints } from "./points";
import type { IdentityKind } from "@/lib/db/schema";

async function outcomeOf(db: Pick<DB, "select">, submissionId: number) {
  const [row] = await db
    .select({ s: schema.submissions, i: schema.identities })
    .from(schema.submissions)
    .leftJoin(schema.identities, eq(schema.submissions.identityId, schema.identities.id))
    .where(eq(schema.submissions.id, submissionId));
  if (!row) throw new Error("Photo not found");
  return { ...row, outcome: photoOutcome(row.s, row.i) };
}

/** A player appeals one of their own "No point" photos. */
export async function createAppeal(db: DB, player: SessionUser, submissionId: number, message: string) {
  const { s, outcome } = await outcomeOf(db, submissionId);
  if (s.userId !== player.id) throw new Error("You can only appeal your own photos.");
  if (outcome.label !== "No point") throw new Error("You can only appeal a photo that got no point.");
  const [existing] = await db.select({ id: schema.appeals.id }).from(schema.appeals).where(eq(schema.appeals.submissionId, submissionId));
  if (existing) throw new Error("You've already appealed this photo.");
  await db.insert(schema.appeals).values({ submissionId, userId: player.id, message: message.trim() || "(no message)" });
}

export async function openAppealCount(db: DB): Promise<number> {
  return (await db.select({ id: schema.appeals.id }).from(schema.appeals).where(eq(schema.appeals.status, "open"))).length;
}

/**
 * Admin decides an appeal. Upheld on a rejected/held photo → accepted into a group (label/kind needed if the AI gave none);
 * upheld on a lost contest → this photo becomes the group's winner.
 */
export async function resolveAppeal(
  db: DB, admin: SessionUser, appealId: number, decision: "upheld" | "denied", response: string,
  identity?: { label: string; kind: IdentityKind },
  points?: number,
) {
  assertAdmin(admin);
  if (!response.trim()) throw new Error("Write a reply for the player");
  if (points != null && !isValidPoints(points)) throw new Error("Points must be a whole number from 1 to 5");
  await db.transaction(async (tx) => {
    const [appeal] = await tx.select().from(schema.appeals).where(and(eq(schema.appeals.id, appealId), eq(schema.appeals.status, "open")));
    if (!appeal) throw new Error("Appeal not found or already decided");
    const { s } = await outcomeOf(tx as unknown as DB, appeal.submissionId);

    if (decision === "upheld") {
      if (s.status === "accepted" && s.identityId) {
        if (points != null) await tx.update(schema.submissions).set({ points: clampPoints(points) }).where(eq(schema.submissions.id, s.id));
        await tx.update(schema.identities)
          .set({ status: "awarded", winnerSubmissionId: s.id, decidedBy: admin.id, decidedAt: new Date(), decisionNote: `Appeal: ${response}` })
          .where(eq(schema.identities.id, s.identityId));
      } else {
        const ai = (s.aiResult ?? {}) as { identity?: string; kind?: string; points?: number };
        const label = identity?.label.trim() || ai.identity;
        const kind = identity?.kind ?? (ai.kind && ai.kind !== "none" ? (ai.kind as IdentityKind) : "thing");
        if (!label) throw new Error("Name the sighting so it can be grouped");
        const old = s.identityId;
        const pts = clampPoints(points ?? (ai.points || 1));
        await tx.update(schema.submissions).set({ status: "accepted", reason: response, identityId: null, flags: [], points: pts }).where(eq(schema.submissions.id, s.id));
        if (old) await refreshIdentity(tx, old);
        await attachToIdentity(tx, s.id, { kind, identity: label, matches_existing: null });
      }
    }
    await tx.update(schema.appeals)
      .set({ status: decision, response, resolvedBy: admin.id, resolvedAt: new Date() })
      .where(eq(schema.appeals.id, appealId));
    await writeAudit(tx, {
      actorId: admin.id, action: "resolve_appeal", target: `submission:${s.id}`,
      before: { status: s.status, reason: s.reason, appeal: appeal.message }, after: { appeal: decision }, note: response,
    });
  });
}
