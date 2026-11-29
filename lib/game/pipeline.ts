import { and, eq, inArray, ne, isNotNull, sql } from "drizzle-orm";
import { schema, type DB } from "@/lib/db";
import { readMetadata, evaluateMetadata } from "@/lib/judge/metadata";
import { sha256, dHash, hamming, isInformativeHash, SAME_IMAGE_MAX_DISTANCE } from "@/lib/judge/hash";
import { originalToJpeg } from "@/lib/judge/decode";
import type { JudgeOutcome, JudgeResult } from "@/lib/judge/ai";
import { identityStatusAfterAdd, suggestWinner } from "./identities";

export type PipelineDeps = {
  db: DB;
  fetchBlob: (url: string) => Promise<Buffer>;
  judge: (jpeg: Buffer, existingLabels: string[]) => Promise<JudgeOutcome>;
  /** Saves the judged JPEG and returns its URL, so the preview is exactly what the AI saw. */
  storePreview?: (userId: number, jpeg: Buffer) => Promise<string>;
};

export type PipelineInput = { userId: number; originalUrl: string; previewUrl?: string };
export type PipelineResult = { id: number | null; status: "accepted" | "pending" | "rejected"; reason: string };

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const REJECT_FLAGS = ["screen_photo", "screenshot", "ai_generated", "cow_not_bull"] as const;

async function usernameOf(db: DB, userId: number) {
  const [u] = await db.select({ username: schema.users.username }).from(schema.users).where(eq(schema.users.id, userId));
  return u?.username ?? "another player";
}

function isUniqueViolation(err: unknown): boolean {
  for (let e = err as { code?: string; cause?: unknown; message?: string } | undefined; e; e = e.cause as typeof e) {
    if (e.code === "23505" || /duplicate key|unique constraint/i.test(e.message ?? "")) return true;
  }
  return false;
}

async function duplicateResult(db: DB, hash: string): Promise<PipelineResult | null> {
  const [dup] = await db.select({ userId: schema.submissions.userId }).from(schema.submissions).where(eq(schema.submissions.sha256, hash));
  if (!dup) return null;
  return { id: null, status: "rejected", reason: `This exact photo was already submitted by ${await usernameOf(db, dup.userId)}.` };
}

/** Recompute an identity's status and suggested winner from its members. */
export async function refreshIdentity(tx: Tx, identityId: number, aiAmbiguous = false) {
  const [ident] = await tx.select().from(schema.identities).where(eq(schema.identities.id, identityId));
  if (!ident) return;
  const members = await tx
    .select({ submissionId: schema.submissions.id, userId: schema.submissions.userId, takenAtUtc: schema.submissions.takenAtUtc })
    .from(schema.submissions)
    .where(and(eq(schema.submissions.identityId, identityId), ne(schema.submissions.status, "rejected")));
  const cands = members.filter((m) => m.takenAtUtc).map((m) => ({ ...m, takenAtUtc: m.takenAtUtc! }));
  const players = new Set(cands.map((c) => c.userId)).size;
  const status = identityStatusAfterAdd(ident.kind, players, aiAmbiguous);
  const { winner } = suggestWinner(cands);
  await tx
    .update(schema.identities)
    .set({ status, winnerSubmissionId: winner?.submissionId ?? null, decidedBy: null, decidedAt: null, decisionNote: null })
    .where(eq(schema.identities.id, identityId));
}

/** Attach an accepted submission to its bull identity (new or existing) and refresh it. */
export async function attachToIdentity(tx: Tx, submissionId: number, verdict: Pick<JudgeResult, "kind" | "identity" | "matches_existing">) {
  const kind = verdict.kind === "none" ? "object" : verdict.kind;
  let identityId: number | undefined;
  if (kind !== "live_bull") {
    const wanted = (verdict.matches_existing ?? verdict.identity).trim().toLowerCase();
    const [existing] = await tx
      .select({ id: schema.identities.id })
      .from(schema.identities)
      .where(and(ne(schema.identities.kind, "live_bull"), sql`lower(${schema.identities.label}) = ${wanted}`));
    identityId = existing?.id;
  }
  if (!identityId) {
    const label = verdict.identity.trim();
    // ON CONFLICT: a concurrent upload may have just created the same group; join it instead of making a twin.
    const [created] = await tx.insert(schema.identities).values({ kind, label }).onConflictDoNothing().returning();
    if (created) identityId = created.id;
    else {
      const [existing] = await tx
        .select({ id: schema.identities.id })
        .from(schema.identities)
        .where(and(ne(schema.identities.kind, "live_bull"), sql`lower(${schema.identities.label}) = ${label.toLowerCase()}`));
      identityId = existing.id;
    }
  }
  await tx.update(schema.submissions).set({ identityId }).where(eq(schema.submissions.id, submissionId));
  await refreshIdentity(tx, identityId);
  return identityId;
}

export async function processSubmission(input: PipelineInput, deps: PipelineDeps): Promise<PipelineResult> {
  const { db } = deps;
  const original = await deps.fetchBlob(input.originalUrl);
  const hash = sha256(original);

  const dup = await duplicateResult(db, hash);
  if (dup) return dup;

  const base = { userId: input.userId, originalUrl: input.originalUrl, previewUrl: input.previewUrl ?? input.originalUrl, sha256: hash };

  const insert = async (row: Partial<typeof schema.submissions.$inferInsert> & { status: PipelineResult["status"]; reason: string }, after?: (tx: Tx, id: number) => Promise<void>): Promise<PipelineResult> => {
    try {
      return await db.transaction(async (tx) => {
        const [s] = await tx.insert(schema.submissions).values({ ...base, ...row }).returning({ id: schema.submissions.id });
        if (after) await after(tx, s.id);
        return { id: s.id, status: row.status, reason: row.reason };
      });
    } catch (err) {
      if (isUniqueViolation(err)) return (await duplicateResult(db, hash)) ?? { id: null, status: "rejected", reason: "This photo was already submitted." };
      throw err;
    }
  };

  const tags = await readMetadata(original);
  const known = await db
    .selectDistinct({ make: schema.submissions.make, model: schema.submissions.model })
    .from(schema.submissions)
    .where(and(eq(schema.submissions.userId, input.userId), ne(schema.submissions.status, "rejected"), isNotNull(schema.submissions.make)));
  const meta = evaluateMetadata(tags, { playerKnownModels: known.map((k) => `${k.make} ${k.model}`) });
  const metadata = JSON.parse(JSON.stringify(tags, (_k, v) => (typeof v === "bigint" ? String(v) : v instanceof Uint8Array ? undefined : v)));
  if (!meta.ok) return insert({ status: "rejected", reason: meta.reason, metadata });

  const jpeg = await originalToJpeg(original);
  if (!jpeg) return insert({ status: "rejected", reason: "Couldn't read this photo file. Upload the original from your camera roll.", metadata });
  const hashHex = await dHash(jpeg);

  const others = await db
    .select({ dhash: schema.submissions.dhash, userId: schema.submissions.userId })
    .from(schema.submissions)
    .where(and(isNotNull(schema.submissions.dhash), inArray(schema.submissions.status, ["accepted", "pending"])));
  const same = !isInformativeHash(hashHex) ? undefined : others.find((o) => isInformativeHash(o.dhash!) && hamming(o.dhash!, hashHex) <= SAME_IMAGE_MAX_DISTANCE);
  if (same) return { id: null, status: "rejected", reason: `Same image as one already submitted by ${await usernameOf(db, same.userId)}.` };

  const labels = (await db.select({ label: schema.identities.label }).from(schema.identities).where(ne(schema.identities.kind, "live_bull"))).map((l) => l.label);
  const outcome = await deps.judge(jpeg, labels);
  const previewUrl = deps.storePreview ? await deps.storePreview(input.userId, jpeg) : base.previewUrl;

  const common = {
    previewUrl, dhash: hashHex, takenAtLocal: meta.takenAtLocal, takenAtUtc: meta.takenAtUtc, make: meta.make, model: meta.model,
    lat: meta.lat, lng: meta.lng, metadata, flags: meta.flags as string[],
  };

  if (outcome.kind === "needs_review") {
    return insert({ ...common, status: "pending", reason: `${outcome.why} The admin will review it.` });
  }
  const v = outcome.result;
  const aiResult = v as unknown as Record<string, unknown>;
  const rejected = !v.is_bull || REJECT_FLAGS.some((f) => v.flags[f]);
  if (rejected) return insert({ ...common, status: "rejected", reason: v.reason, aiResult });
  if (v.kind !== "live_bull" && v.matches_existing && !labels.some((l) => l.toLowerCase() === v.matches_existing!.trim().toLowerCase())) {
    return insert({ ...common, status: "pending", reason: `${v.reason} The admin will check which bull this is.`, aiResult, flags: [...meta.flags, "ai_unmatched_group"] });
  }
  if (v.flags.ambiguous) {
    return insert({ ...common, status: "pending", reason: `${v.reason} The admin will make the final call.`, aiResult, flags: [...meta.flags, "ai_ambiguous"] });
  }
  return insert({ ...common, status: "accepted", reason: v.reason, aiResult }, async (tx, id) => {
    await attachToIdentity(tx, id, v);
  });
}
