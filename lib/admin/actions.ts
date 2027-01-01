import { and, eq, ne, sql } from "drizzle-orm";
import { schema, type DB } from "@/lib/db";
import { assertAdmin, type SessionUser } from "@/lib/auth/guards";
import { writeAudit } from "@/lib/audit";
import { attachToIdentity, refreshIdentity } from "@/lib/game/pipeline";
import { isValidAdminPoints, isValidPoints } from "@/lib/game/points";
import { setResultsRevealed } from "@/lib/game/settings";
import type { IdentityKind } from "@/lib/db/schema";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

async function identityRow(tx: Tx, id: number) {
  const [row] = await tx.select().from(schema.identities).where(eq(schema.identities.id, id));
  if (!row) throw new Error("Group not found");
  return row;
}
async function submissionRow(tx: Tx, id: number) {
  const [row] = await tx.select().from(schema.submissions).where(eq(schema.submissions.id, id));
  if (!row) throw new Error("Photo not found");
  return row;
}
const snap = (i: { status: string; winnerSubmissionId: number | null; label: string }) => ({ status: i.status, winnerSubmissionId: i.winnerSubmissionId, label: i.label });

export async function confirmWinner(db: DB, actor: SessionUser, identityId: number, submissionId: number, note?: string) {
  assertAdmin(actor);
  await db.transaction(async (tx) => {
    const before = await identityRow(tx, identityId);
    const s = await submissionRow(tx, submissionId);
    if (s.identityId !== identityId) throw new Error("That photo is not in this group");
    await tx.update(schema.identities)
      .set({ status: "awarded", winnerSubmissionId: submissionId, decidedBy: actor.id, decidedAt: new Date(), decisionNote: note ?? null })
      .where(eq(schema.identities.id, identityId));
    await writeAudit(tx, { actorId: actor.id, action: "confirm_winner", target: `identity:${identityId}`, before: snap(before),
      after: { status: "awarded", winnerSubmissionId: submissionId, label: before.label }, note });
  });
}

export async function mergeIdentities(db: DB, actor: SessionUser, keepId: number, mergeId: number, note?: string) {
  assertAdmin(actor);
  if (keepId === mergeId) throw new Error("Pick two different groups");
  await db.transaction(async (tx) => {
    const keep = await identityRow(tx, keepId);
    const gone = await identityRow(tx, mergeId);
    await tx.update(schema.submissions).set({ identityId: keepId }).where(eq(schema.submissions.identityId, mergeId));
    await tx.delete(schema.identities).where(eq(schema.identities.id, mergeId));
    await refreshIdentity(tx, keepId);
    await writeAudit(tx, { actorId: actor.id, action: "merge_identities", target: `identity:${keepId}`,
      before: { keep: snap(keep), merged: snap(gone) }, after: { status: "awarded" }, note });
  });
}

export async function splitSubmission(db: DB, actor: SessionUser, submissionId: number, note?: string) {
  assertAdmin(actor);
  await db.transaction(async (tx) => {
    const s = await submissionRow(tx, submissionId);
    if (!s.identityId) throw new Error("That photo is not in a group");
    const old = await identityRow(tx, s.identityId);
    const ai = (s.aiResult ?? {}) as { identity?: string };
    const [created] = await tx.insert(schema.identities)
      .values({ kind: old.kind, label: `${ai.identity ?? old.label} (#${s.id})` }).returning();
    await tx.update(schema.submissions).set({ identityId: created.id }).where(eq(schema.submissions.id, submissionId));
    await refreshIdentity(tx, created.id);
    await refreshIdentity(tx, old.id);
    await writeAudit(tx, { actorId: actor.id, action: "split_submission", target: `submission:${submissionId}`,
      before: { identityId: old.id }, after: { identityId: created.id }, note });
  });
}

export async function renameIdentity(db: DB, actor: SessionUser, identityId: number, label: string) {
  assertAdmin(actor);
  const clean = label.trim();
  if (!clean) throw new Error("Name can't be empty");
  await db.transaction(async (tx) => {
    const before = await identityRow(tx, identityId);
    if (before.kind !== "person") {
      const [clash] = await tx
        .select({ id: schema.identities.id })
        .from(schema.identities)
        .where(and(ne(schema.identities.id, identityId), ne(schema.identities.kind, "person"), sql`lower(${schema.identities.label}) = ${clean.toLowerCase()}`));
      if (clash) throw new Error("Another sighting already has that name — merge the two groups instead.");
    }
    await tx.update(schema.identities).set({ label: clean }).where(eq(schema.identities.id, identityId));
    await writeAudit(tx, { actorId: actor.id, action: "rename_identity", target: `identity:${identityId}`, before: { label: before.label }, after: { label: clean } });
  });
}

export async function overrideVerdict(
  db: DB, actor: SessionUser, submissionId: number, decision: "accepted" | "rejected", reason: string,
  identity?: { label: string; kind: IdentityKind },
  points?: number,
) {
  assertAdmin(actor);
  if (!reason.trim()) throw new Error("Give the player a reason");
  if (points != null && !isValidAdminPoints(points)) throw new Error("Points must be a whole number from 0 to 5");
  await db.transaction(async (tx) => {
    const s = await submissionRow(tx, submissionId);
    const oldIdentity = s.identityId;
    if (decision === "rejected") {
      await tx.update(schema.submissions).set({ status: "rejected", reason, identityId: null, flags: [], points: null }).where(eq(schema.submissions.id, submissionId));
      if (oldIdentity) await refreshIdentity(tx, oldIdentity);
    } else {
      const ai = (s.aiResult ?? {}) as { identity?: string; kind?: string; points?: number };
      const label = identity?.label.trim() || ai.identity;
      const kind: IdentityKind = identity?.kind ?? (ai.kind === "person" ? "person" : "thing");
      if (!label) throw new Error("Name the sighting so it can be grouped");
      const pts = points ?? (isValidPoints(ai.points) ? ai.points : s.points ?? 1);
      await tx.update(schema.submissions).set({ status: "accepted", reason, identityId: null, flags: [], points: pts }).where(eq(schema.submissions.id, submissionId));
      if (oldIdentity) await refreshIdentity(tx, oldIdentity);
      await attachToIdentity(tx, submissionId, { kind, identity: label, matches_existing: null });
    }
    await writeAudit(tx, { actorId: actor.id, action: "override_verdict", target: `submission:${submissionId}`,
      before: { status: s.status, reason: s.reason, points: s.points }, after: { status: decision, reason, points: decision === "accepted" ? points ?? null : null } });
  });
}

/** Admin changes how many points (0–5) an accepted sighting is worth. */
export async function setPoints(db: DB, actor: SessionUser, submissionId: number, points: number, note?: string) {
  assertAdmin(actor);
  if (!isValidAdminPoints(points)) throw new Error("Points must be a whole number from 0 to 5");
  await db.transaction(async (tx) => {
    const s = await submissionRow(tx, submissionId);
    if (s.status !== "accepted") throw new Error("Only accepted sightings have points — accept it first");
    await tx.update(schema.submissions).set({ points }).where(eq(schema.submissions.id, submissionId));
    await writeAudit(tx, { actorId: actor.id, action: "set_points", target: `submission:${submissionId}`, before: { points: s.points }, after: { points }, note });
  });
}

export async function revealResults(actor: SessionUser, value: boolean) {
  assertAdmin(actor);
  await setResultsRevealed(actor.id, value);
}
