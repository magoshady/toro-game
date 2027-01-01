import { and, asc, between, eq, ne, isNotNull, sql } from "drizzle-orm";
import { schema, type DB } from "@/lib/db";
import { readMetadata, evaluateMetadata, inAppCameraMeta, NO_CAMERA_REASON } from "@/lib/judge/metadata";
import { sha256, dHash, hamming, isInformativeHash, SAME_IMAGE_MAX_DISTANCE } from "@/lib/judge/hash";
import { originalToJpeg } from "@/lib/judge/decode";
import type { JudgeOutcome, JudgeResult, VideoJudgeResult } from "@/lib/judge/ai";
import { probeVideo, evaluateVideoMetadata, extractFrames } from "@/lib/judge/video";
import { identityStatusAfterAdd, sameSpot, suggestWinner, SAME_SPOT_MINUTES } from "./identities";
import { clampPoints } from "./points";
import { chooseLocation, type DeviceFix } from "./device-location";
import { collectChecks, shouldHold, HELD_FLAG, HELD_REASON, LOOKALIKE_MAX_DISTANCE, type Checks, type DupHit, type TamperFlag } from "./tamper";
export { clampPoints };

export type PipelineDeps = {
  db: DB;
  fetchBlob: (url: string) => Promise<Buffer>;
  judge: (jpeg: Buffer, existingLabels: string[]) => Promise<JudgeOutcome>;
  /** Saves the judged JPEG and returns its URL, so the preview is exactly what the AI saw. */
  storePreview?: (userId: number, jpeg: Buffer) => Promise<string>;
  /** Videos: a path/URL ffmpeg can read with range requests (never downloaded whole), its size, and the video judge. */
  videoSource?: (url: string) => Promise<string>;
  videoSize?: (url: string) => Promise<number>;
  judgeVideo?: (frames: Buffer[], existingLabels: string[]) => Promise<JudgeOutcome<VideoJudgeResult>>;
};

export type PipelineInput = {
  userId: number; originalUrl: string; previewUrl?: string; media?: "photo" | "video";
  /** Where the phone was when the player sent it. Used only when the file has no GPS of its own (camera shots taken through the browser never do). */
  deviceFix?: DeviceFix | null;
  /** Taken with the game's camera button just now (when, per the phone). Such shots carry no camera metadata at all. */
  inAppCamera?: { capturedAt: Date } | null;
  /** When the server got it. "First photo wins" never lets a camera-roll date claim more than 3 h before this. Without it (scripts, tests) the time checks are skipped. */
  receivedAt?: Date;
  /** The sending browser's user agent, to compare with the camera named in the file. */
  userAgent?: string | null;
};
export type PipelineResult = {
  id: number | null; status: "accepted" | "pending" | "rejected"; reason: string; points?: number;
  /** Accepted, but the same thing was already scored with an earlier photo. */
  alreadyScored?: boolean;
  /** Accepted, but with no location (file had none and the phone gave none). */
  noLocation?: boolean;
  /** The AI accepted it, but it carries a sign of edited data, so it waits for the admin before it scores. */
  held?: boolean;
};

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const HARD_REJECT_FLAGS = ["screen_photo", "screenshot", "ai_generated", "not_football"] as const;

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

async function duplicateResult(db: DB, hash: string, what = "photo"): Promise<PipelineResult | null> {
  const [dup] = await db.select({ userId: schema.submissions.userId }).from(schema.submissions).where(eq(schema.submissions.sha256, hash));
  if (!dup) return null;
  return { id: null, status: "rejected", reason: `This exact ${what} was already submitted by ${await usernameOf(db, dup.userId)}.` };
}

/** Recompute an identity's status and suggested winner from its members. */
export async function refreshIdentity(tx: Tx, identityId: number, aiAmbiguous = false) {
  const [ident] = await tx.select().from(schema.identities).where(eq(schema.identities.id, identityId));
  if (!ident) return;
  const members = await tx
    .select({
      submissionId: schema.submissions.id, userId: schema.submissions.userId, takenAtUtc: schema.submissions.takenAtUtc,
      rankAt: sql<string | null>`${schema.submissions.metadata}->'_checks'->>'rankAt'`,
      capture: sql<string | null>`${schema.submissions.metadata}->>'_capture'`,
    })
    .from(schema.submissions)
    .where(and(eq(schema.submissions.identityId, identityId), ne(schema.submissions.status, "rejected")));
  const cands = members.filter((m) => m.takenAtUtc).map((m) => {
    // Photos sent since the tamper checks rank by their checked time; older ones by their own date, as before.
    const rank = m.rankAt ? new Date(m.rankAt) : null;
    const ok = rank != null && !Number.isNaN(rank.getTime());
    return { submissionId: m.submissionId, userId: m.userId, takenAtUtc: rank && ok ? rank : new Date(m.takenAtUtc!), trusted: m.capture === "in_app_camera", checked: ok };
  });
  const players = new Set(cands.map((c) => c.userId)).size;
  const { winner, tie, clash } = suggestWinner(cands);
  // An exact tie, or a camera-roll photo just ahead of another player's game-camera shot: the admin picks who was first.
  const status = tie || clash ? "pending" : identityStatusAfterAdd(ident.kind, players, aiAmbiguous);
  await tx
    .update(schema.identities)
    .set({ status, winnerSubmissionId: winner?.submissionId ?? null, decidedBy: null, decidedAt: null, decisionNote: null })
    .where(eq(schema.identities.id, identityId));
  return status;
}

/** A group of the same kind with a photo taken within 100 m and 15 minutes of this one (several players snapping the same thing or person). */
async function sameSpotIdentity(tx: Tx, submissionId: number, kind: "person" | "thing"): Promise<number | undefined> {
  const [me] = await tx
    .select({ lat: schema.submissions.lat, lng: schema.submissions.lng, takenAtUtc: schema.submissions.takenAtUtc })
    .from(schema.submissions)
    .where(eq(schema.submissions.id, submissionId));
  if (!me?.takenAtUtc || me.lat == null || me.lng == null || !Number.isFinite(me.lat) || !Number.isFinite(me.lng)) return undefined;
  const window = SAME_SPOT_MINUTES * 60_000;
  const near = await tx
    .select({ identityId: schema.submissions.identityId, lat: schema.submissions.lat, lng: schema.submissions.lng, takenAtUtc: schema.submissions.takenAtUtc })
    .from(schema.submissions)
    .innerJoin(schema.identities, eq(schema.identities.id, schema.submissions.identityId))
    .where(and(
      ne(schema.submissions.id, submissionId),
      ne(schema.submissions.status, "rejected"),
      eq(schema.identities.kind, kind),
      isNotNull(schema.submissions.lat),
      isNotNull(schema.submissions.lng),
      between(schema.submissions.takenAtUtc, new Date(me.takenAtUtc.getTime() - window), new Date(me.takenAtUtc.getTime() + window)),
    ))
    .orderBy(asc(schema.submissions.takenAtUtc), asc(schema.submissions.id));
  return near.find((n) => sameSpot(me, n))?.identityId ?? undefined;
}

/** Attach an accepted submission to its sighting group (new or existing) and refresh it. */
export async function attachToIdentity(tx: Tx, submissionId: number, verdict: Pick<JudgeResult, "kind" | "identity" | "matches_existing">) {
  const kind = verdict.kind === "none" ? "thing" : verdict.kind;
  let identityId: number | undefined;
  if (kind !== "person") {
    const wanted = (verdict.matches_existing ?? verdict.identity).trim().toLowerCase();
    const [existing] = await tx
      .select({ id: schema.identities.id })
      .from(schema.identities)
      .where(and(ne(schema.identities.kind, "person"), sql`lower(${schema.identities.label}) = ${wanted}`));
    identityId = existing?.id;
  }
  // Same place, same moment: one sighting, whoever took the photo first gets the points.
  identityId ??= await sameSpotIdentity(tx, submissionId, kind);
  if (!identityId) {
    const label = verdict.identity.trim();
    // ON CONFLICT: a concurrent upload may have just created the same group; join it instead of making a twin.
    const [created] = await tx.insert(schema.identities).values({ kind, label }).onConflictDoNothing().returning();
    if (created) identityId = created.id;
    else {
      const [existing] = await tx
        .select({ id: schema.identities.id })
        .from(schema.identities)
        .where(and(ne(schema.identities.kind, "person"), sql`lower(${schema.identities.label}) = ${label.toLowerCase()}`));
      identityId = existing.id;
    }
  }
  await tx.update(schema.submissions).set({ identityId }).where(eq(schema.submissions.id, submissionId));
  await refreshIdentity(tx, identityId);
  return identityId;
}

type Row = Partial<typeof schema.submissions.$inferInsert> & { status: PipelineResult["status"]; reason: string };

function makeInsert(db: DB, base: { userId: number; originalUrl: string; previewUrl: string; sha256: string }, what: string) {
  return async (row: Row, after?: (tx: Tx, id: number) => Promise<void>): Promise<PipelineResult> => {
    try {
      return await db.transaction(async (tx) => {
        const [s] = await tx.insert(schema.submissions).values({ ...base, ...row }).returning({ id: schema.submissions.id });
        if (after) await after(tx, s.id);
        return { id: s.id, status: row.status, reason: row.reason, ...(row.points ? { points: row.points } : {}) };
      });
    } catch (err) {
      if (isUniqueViolation(err)) return (await duplicateResult(db, base.sha256, what)) ?? { id: null, status: "rejected", reason: `This ${what} was already submitted.` };
      throw err;
    }
  };
}

async function knownDevices(db: DB, userId: number) {
  const known = await db
    .selectDistinct({ make: schema.submissions.make, model: schema.submissions.model })
    .from(schema.submissions)
    .where(and(eq(schema.submissions.userId, userId), ne(schema.submissions.status, "rejected"), isNotNull(schema.submissions.make), ne(schema.submissions.make, "")));
  return known.map((k) => `${k.make} ${k.model}`);
}

async function existingLabels(db: DB) {
  return (await db.select({ label: schema.identities.label }).from(schema.identities).where(ne(schema.identities.kind, "person"))).map((l) => l.label);
}

export type Decision = {
  status: PipelineResult["status"]; reason: string; aiResult?: Record<string, unknown>; flags: string[];
  /** When set, the submission joins (or starts) this sighting's group. */
  attach?: Pick<JudgeResult, "kind" | "identity" | "matches_existing">;
  /** Accepted only: 1–5. */
  points?: number;
};

/** The AI's verdict → the call. The AI always decides; only a technical failure leaves something waiting. */
export function decide(outcome: JudgeOutcome<JudgeResult>, labels: string[], metaFlags: string[]): Decision {
  if (outcome.kind === "needs_review") {
    return { status: "pending", reason: `${outcome.why} We'll re-run the judge shortly.`, flags: metaFlags };
  }
  const v = outcome.result;
  const aiResult = v as unknown as Record<string, unknown>;
  if (HARD_REJECT_FLAGS.some((f) => v.flags[f]) || !v.counts || v.kind === "none") {
    return { status: "rejected", reason: v.reason, aiResult, flags: metaFlags };
  }
  const unmatched = v.kind !== "person" && !!v.matches_existing && !labels.some((l) => l.toLowerCase() === v.matches_existing!.trim().toLowerCase());
  return {
    status: "accepted", reason: v.reason, aiResult, points: clampPoints(v.points),
    flags: unmatched ? [...metaFlags, "ai_unmatched_group"] : metaFlags,
    attach: unmatched ? { ...v, matches_existing: null } : v,
  };
}

async function settle(
  insert: ReturnType<typeof makeInsert>, common: Omit<Row, "status" | "reason">, metaFlags: string[], outcome: JudgeOutcome<JudgeResult>, labels: string[],
  tamper: { flags: TamperFlag[]; hold: boolean },
): Promise<PipelineResult> {
  const d = decide(outcome, labels, [...metaFlags, ...tamper.flags]);
  if (d.status === "accepted" && tamper.hold) {
    // Keeps the AI's verdict and points for the admin; no group until they accept it, so it scores nothing yet.
    const r = await insert({ ...common, status: "pending", reason: HELD_REASON, aiResult: d.aiResult, flags: [...d.flags, HELD_FLAG], points: d.points ?? null });
    return r.id == null ? r : { id: r.id, status: r.status, reason: r.reason, held: true };
  }
  let alreadyScored = false;
  const result = await insert(
    { ...common, status: d.status, reason: d.reason, aiResult: d.aiResult, flags: d.flags, points: d.points ?? null },
    d.attach ? async (tx, id) => {
      const groupId = await attachToIdentity(tx, id, d.attach!);
      const [g] = await tx.select({ winner: schema.identities.winnerSubmissionId }).from(schema.identities).where(eq(schema.identities.id, groupId));
      alreadyScored = g?.winner !== id;
    } : undefined,
  );
  const out = alreadyScored && result.id != null ? { ...result, alreadyScored: true } : result;
  return out.status === "accepted" && (common.lat == null || common.lng == null) ? { ...out, noLocation: true } : out;
}

export { existingLabels };

/** What's kept in metadata._checks: the checks, plus the phone's location when it was sent (the location note drops it when the photo had its own GPS). */
function checksNote(c: Checks, fix: DeviceFix | null | undefined): Record<string, unknown> {
  return { ...c, ...(fix ? { phoneFix: fix } : {}) };
}

export async function processSubmission(input: PipelineInput, deps: PipelineDeps): Promise<PipelineResult> {
  if (input.media === "video") return processVideo(input, deps);
  const { db } = deps;
  const original = await deps.fetchBlob(input.originalUrl);
  const hash = sha256(original);

  const dup = await duplicateResult(db, hash);
  if (dup) return dup;

  const base = { userId: input.userId, originalUrl: input.originalUrl, previewUrl: input.previewUrl ?? input.originalUrl, sha256: hash };
  const insert = makeInsert(db, base, "photo");

  const tags = await readMetadata(original);
  let meta = evaluateMetadata(tags, { playerKnownModels: await knownDevices(db, input.userId) });
  const metadata = JSON.parse(JSON.stringify(tags, (_k, v) => (typeof v === "bigint" ? String(v) : v instanceof Uint8Array ? undefined : v)));
  // The phone stripped the camera metadata from a shot taken with the game's camera button: that's expected, not a screenshot.
  const liveShot = !!input.inAppCamera && !meta.ok && meta.reason === NO_CAMERA_REASON && tags._aiMarker !== true;
  if (liveShot) {
    meta = inAppCameraMeta(input.inAppCamera!.capturedAt);
    metadata._capture = "in_app_camera";
  }
  const jpeg = await originalToJpeg(original);
  const hashHex = jpeg ? await dHash(jpeg).catch(() => null) : null;
  // Rejected photos keep their image hash too, so the same picture sent again with edited data is spotted.
  if (!meta.ok) return insert({ status: "rejected", reason: meta.reason, metadata, dhash: hashHex });
  if (!jpeg || !hashHex) return insert({ status: "rejected", reason: "Couldn't read this photo file. Upload the original from your camera roll.", metadata });

  const others = await db
    .select({ id: schema.submissions.id, dhash: schema.submissions.dhash, userId: schema.submissions.userId, status: schema.submissions.status })
    .from(schema.submissions)
    .where(and(isNotNull(schema.submissions.dhash), eq(schema.submissions.media, "photo")));
  const informative = isInformativeHash(hashHex);
  const near = !informative ? [] : others
    .filter((o) => isInformativeHash(o.dhash!))
    .map((o) => ({ ...o, d: hamming(o.dhash!, hashHex) }))
    .filter((o) => o.d <= LOOKALIKE_MAX_DISTANCE)
    .sort((a, b) => a.d - b.d);
  const same = near.find((o) => o.status !== "rejected" && o.d <= SAME_IMAGE_MAX_DISTANCE);
  if (same) return { id: null, status: "rejected", reason: `Same image as one already submitted by ${await usernameOf(db, same.userId)}.` };
  const sameAsRejected = near.find((o) => o.status === "rejected" && o.d <= SAME_IMAGE_MAX_DISTANCE);
  const lookalike = near.find((o) => o.status !== "rejected");
  const dupRow = sameAsRejected ?? lookalike;
  const dupHit: DupHit | null = dupRow
    ? { flag: sameAsRejected ? "same_image_as_rejected" : "looks_like_another_photo", id: dupRow.id, who: await usernameOf(db, dupRow.userId), rejected: dupRow.status === "rejected" }
    : null;

  const labels = await existingLabels(db);
  const outcome = await deps.judge(jpeg, labels);
  const previewUrl = deps.storePreview ? await deps.storePreview(input.userId, jpeg) : base.previewUrl;

  const loc = chooseLocation(meta, meta.takenAtUtc, input.deviceFix);
  const checks = collectChecks({
    tags, make: meta.make, file: { lat: meta.lat, lng: meta.lng }, takenAtUtc: meta.takenAtUtc, fix: input.deviceFix,
    receivedAt: input.receivedAt ?? null, trusted: liveShot, userAgent: input.userAgent, dup: dupHit,
  });
  const fullMeta = { ...metadata, _location: loc.note, _checks: checksNote(checks, input.deviceFix) };
  const common = {
    previewUrl, dhash: hashHex, takenAtLocal: meta.takenAtLocal, takenAtUtc: meta.takenAtUtc, make: meta.make, model: meta.model,
    lat: loc.lat, lng: loc.lng, metadata: fullMeta, flags: meta.flags as string[],
  };
  return settle(insert, common, meta.flags, outcome, labels, { flags: checks.flags, hold: shouldHold(checks.flags, fullMeta) });
}

const VIDEO_UNREADABLE = "Couldn't read this video. Upload the original from your camera roll.";

async function processVideo(input: PipelineInput, deps: PipelineDeps): Promise<PipelineResult> {
  const { db } = deps;
  if (!deps.videoSource || !deps.videoSize || !deps.judgeVideo) throw new Error("Video support is not configured");
  const src = await deps.videoSource(input.originalUrl);
  const [probe, size] = await Promise.all([probeVideo(src), deps.videoSize(input.originalUrl)]);

  // Identity of the file without downloading it: its own recording metadata + duration + byte size.
  const t = probe.tags;
  const videoKey = sha256(Buffer.from(["video", t["com.apple.quicktime.creationdate"] ?? t.creation_time ?? "", probe.durationS.toFixed(2), size].join("|")));
  const dup = await duplicateResult(db, videoKey, "video");
  if (dup) return dup;

  const base = { userId: input.userId, originalUrl: input.originalUrl, previewUrl: input.originalUrl, sha256: videoKey };
  const insert = makeInsert(db, base, "video");
  const metadata = { ...t, durationS: probe.durationS, sizeBytes: size };

  if (!probe.hasVideo || probe.durationS <= 0) return insert({ status: "rejected", reason: VIDEO_UNREADABLE, metadata, media: "video" });
  const meta = evaluateVideoMetadata(probe, { playerKnownModels: await knownDevices(db, input.userId) });
  if (!meta.ok) return insert({ status: "rejected", reason: meta.reason, metadata, media: "video", durationS: probe.durationS });

  const frames = await extractFrames(src, probe.durationS);
  if (!frames.length) return insert({ status: "rejected", reason: VIDEO_UNREADABLE, metadata, media: "video", durationS: probe.durationS });

  const labels = await existingLabels(db);
  const outcome = await deps.judgeVideo(frames, labels);
  const best = outcome.kind === "verdict" ? Math.min(Math.max(0, Math.round(outcome.result.best_frame)), frames.length - 1) : Math.floor(frames.length / 2);
  const thumb = frames[best];
  const previewUrl = deps.storePreview ? await deps.storePreview(input.userId, thumb) : base.previewUrl;

  const loc = chooseLocation(meta, meta.takenAtUtc, input.deviceFix);
  const checks = collectChecks({
    tags: null, make: meta.make, file: { lat: meta.lat, lng: meta.lng }, takenAtUtc: meta.takenAtUtc, fix: input.deviceFix,
    receivedAt: input.receivedAt ?? null, trusted: false, userAgent: input.userAgent,
  });
  const fullMeta = { ...metadata, _location: loc.note, _checks: checksNote(checks, input.deviceFix) };
  const common = {
    media: "video" as const, durationS: probe.durationS, previewUrl, dhash: await dHash(thumb),
    takenAtLocal: meta.takenAtLocal, takenAtUtc: meta.takenAtUtc, make: meta.make, model: meta.model,
    lat: loc.lat, lng: loc.lng, metadata: fullMeta, flags: meta.flags as string[],
  };
  return settle(insert, common, meta.flags, outcome as JudgeOutcome<JudgeResult>, labels, { flags: checks.flags, hold: shouldHold(checks.flags, fullMeta) });
}
