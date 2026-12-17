import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import { eq } from "drizzle-orm";
import { processSubmission, type PipelineDeps } from "@/lib/game/pipeline";
import type { JudgeOutcome, JudgeResult } from "@/lib/judge/ai";
import { NO_CAMERA_REASON } from "@/lib/judge/metadata";
import { schema, type DB } from "@/lib/db";
import { freshDb } from "../helpers/db";
import { fakePhonePhoto } from "../helpers/photo";

// The real iPhone fixtures (HEIC photo, .mov clip) were recorded in 2026; tests using them play a 2026 game.
const year = vi.hoisted(() => ({ GAME_YEAR: 2027 }));
vi.mock("@/lib/game/year", () => year);
const fixturesYear = () => { year.GAME_YEAR = 2026; };

const okFlags = { screen_photo: false, screenshot: false, ai_generated: false, not_football: false, ambiguous: false };
const bull = (over: Partial<JudgeResult> = {}): JudgeOutcome => ({
  kind: "verdict",
  result: { counts: true, kind: "thing", identity: "Osborne bull", matches_existing: null, points: 3, flags: okFlags, confidence: 0.9, reason: "Osborne bull.", ...over },
});

let db: DB;
let ana: number;
let rodri: number;
let blobs: Map<string, Buffer>;

function deps(judge: (jpeg: Buffer, labels: string[]) => Promise<JudgeOutcome>): PipelineDeps {
  return { db, judge, fetchBlob: async (url) => blobs.get(url)! };
}

beforeEach(async () => {
  year.GAME_YEAR = 2027;
  db = await freshDb();
  const [a, r] = await db.insert(schema.users).values([
    { username: "ana", passwordHash: "x" }, { username: "rodri", passwordHash: "x" },
  ]).returning();
  ana = a.id;
  rodri = r.id;
  blobs = new Map();
});

async function put(name: string, buf: Buffer) {
  blobs.set(name, buf);
  return name;
}

describe("processSubmission", () => {
  it("rejects a WhatsApp copy on metadata without calling the AI", async () => {
    const url = await put("o1", fs.readFileSync("tests/fixtures/PHOTO-2026-08-27-18-05-27.jpg"));
    const judge = vi.fn();
    const r = await processSubmission({ userId: ana, originalUrl: url, previewUrl: url }, deps(judge));
    expect(r).toMatchObject({ status: "rejected", reason: NO_CAMERA_REASON });
    expect(judge).not.toHaveBeenCalled();
    const [row] = await db.select().from(schema.submissions);
    expect(row.status).toBe("rejected");
  });

  it("awards a first-time bull", async () => {
    const url = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:04:01 10:00:00", offset: "+11:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: url, previewUrl: url }, deps(async () => bull()));
    expect(r.status).toBe("accepted");
    const [ident] = await db.select().from(schema.identities);
    expect(ident).toMatchObject({ label: "Osborne bull", status: "awarded", winnerSubmissionId: r.id });
  });

  it("stores exactly one row when the same photo is submitted twice at once (Review Focus 5)", async () => {
    const photo = await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:04:01 10:00:00" });
    const u1 = await put("o1", photo);
    const u2 = await put("o2", Buffer.from(photo));
    const d = deps(async () => bull());
    const results = await Promise.all([
      processSubmission({ userId: ana, originalUrl: u1, previewUrl: u1 }, d),
      processSubmission({ userId: ana, originalUrl: u2, previewUrl: u2 }, d),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["accepted", "rejected"]);
    expect(results.find((r) => r.status === "rejected")!.reason).toMatch(/already submitted by ana/);
    expect(await db.select().from(schema.submissions)).toHaveLength(1);
  });

  it("rejects the same image re-saved (perceptual match)", async () => {
    const sharp = (await import("sharp")).default;
    const gradient = await sharp(Buffer.from(Array.from({ length: 64 * 48 * 3 }, (_, i) => (i * 7) % 256)), { raw: { width: 64, height: 48, channels: 3 } }).resize(400, 300).png().toBuffer();
    const base = await sharp(gradient).jpeg().withExif({ IFD0: { Make: "Apple", Model: "iPhone 15" }, IFD2: { DateTimeOriginal: "2027:04:01 10:00:00" } }).toBuffer();
    const resaved = await sharp(gradient).jpeg({ quality: 60 }).withExif({ IFD0: { Make: "Apple", Model: "iPhone 15" }, IFD2: { DateTimeOriginal: "2027:04:01 10:00:01" } }).toBuffer();
    await processSubmission({ userId: ana, originalUrl: await put("o1", base), previewUrl: "o1" }, deps(async () => bull()));
    const r = await processSubmission({ userId: rodri, originalUrl: await put("o2", resaved), previewUrl: "o2" }, deps(async () => bull()));
    expect(r).toMatchObject({ status: "rejected", reason: "Same image as one already submitted by ana." });
  });

  it("gives a contested logo straight to the earliest photo by UTC (no admin step)", async () => {
    const late = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:10 09:00:00", offset: "+10:00", colour: { r: 10, g: 10, b: 200 } }));
    const early = await put("o2", await fakePhonePhoto({ make: "Google", model: "Pixel 9", dateTimeOriginal: "2027:06:01 09:00:00", offset: "+02:00", colour: { r: 200, g: 200, b: 10 } }));
    const first = await processSubmission({ userId: ana, originalUrl: late, previewUrl: late }, deps(async () => bull()));
    const labelsSeen: string[][] = [];
    const second = await processSubmission(
      { userId: rodri, originalUrl: early, previewUrl: early },
      deps(async (_j, labels) => { labelsSeen.push(labels); return bull({ matches_existing: "Osborne bull" }); }),
    );
    expect(labelsSeen[0]).toEqual(["Osborne bull"]);
    expect(first.status).toBe("accepted");
    expect(second.status).toBe("accepted");
    const idents = await db.select().from(schema.identities);
    expect(idents).toHaveLength(1);
    expect(idents[0]).toMatchObject({ status: "awarded", winnerSubmissionId: second.id });
  });

  it("tells the second player the thing was already scored instead of showing points", async () => {
    const early = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:01 09:00:00", colour: { r: 10, g: 10, b: 200 } }));
    const late = await put("o2", await fakePhonePhoto({ make: "Google", model: "Pixel 9", dateTimeOriginal: "2027:06:10 09:00:00", colour: { r: 200, g: 200, b: 10 } }));
    const first = await processSubmission({ userId: ana, originalUrl: early, previewUrl: early }, deps(async () => bull()));
    const second = await processSubmission({ userId: rodri, originalUrl: late, previewUrl: late }, deps(async () => bull({ matches_existing: "Osborne bull" })));
    expect(first).toMatchObject({ status: "accepted", points: 3 });
    expect(first.alreadyScored).toBeUndefined();
    expect(second).toMatchObject({ status: "accepted", alreadyScored: true });
  });

  it("keeps a single player's repeat of their own brand awarded to their earliest photo", async () => {
    const a = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:10 09:00:00", colour: { r: 10, g: 200, b: 10 } }));
    const b = await put("o2", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:03:10 09:00:00", colour: { r: 250, g: 0, b: 250 } }));
    const first = await processSubmission({ userId: ana, originalUrl: a, previewUrl: a }, deps(async () => bull()));
    const second = await processSubmission({ userId: ana, originalUrl: b, previewUrl: b }, deps(async () => bull({ matches_existing: "Osborne bull" })));
    const [ident] = await db.select().from(schema.identities);
    expect(ident).toMatchObject({ status: "awarded", winnerSubmissionId: second.id });
    expect(first.id).not.toBe(second.id);
  });

  it("rejects a cow with horns with the AI's reason", async () => {
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:10 09:00:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u },
      deps(async () => bull({ counts: false, kind: "none", flags: { ...okFlags, not_football: true }, reason: "That's a cow with horns." })));
    expect(r).toMatchObject({ status: "rejected", reason: "That's a cow with horns." });
    expect(await db.select().from(schema.identities)).toHaveLength(0);
  });

  it("sends AI failures to the admin review queue", async () => {
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:10 09:00:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u },
      deps(async () => ({ kind: "needs_review", why: "The AI judge was unavailable (529)." })));
    expect(r).toMatchObject({ status: "pending" });
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, r.id!));
    expect(row.identityId).toBeNull();
  });

  it("gives each live bull photo its own point", async () => {
    const a = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:10 09:00:00", colour: { r: 1, g: 2, b: 3 } }));
    const b = await put("o2", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:11 09:00:00", colour: { r: 255, g: 255, b: 255 } }));
    const live = bull({ kind: "person", identity: "Black bull in a paddock" });
    await processSubmission({ userId: ana, originalUrl: a, previewUrl: a }, deps(async () => live));
    await processSubmission({ userId: rodri, originalUrl: b, previewUrl: b }, deps(async () => live));
    const idents = await db.select().from(schema.identities);
    expect(idents.map((i) => i.status)).toEqual(["awarded", "awarded"]);
  });
});

describe("perceptual match on featureless photos", () => {
  it("does not call two different plain dark photos the same image", async () => {
    const sharp = (await import("sharp")).default;
    const plain = (rgb: { r: number; g: number; b: number }, date: string) =>
      sharp({ create: { width: 400, height: 300, channels: 3, background: rgb } })
        .jpeg().withExif({ IFD0: { Make: "Apple", Model: "iPhone 15" }, IFD2: { DateTimeOriginal: date } }).toBuffer();
    const a = await put("o1", await plain({ r: 5, g: 5, b: 5 }, "2027:04:01 22:00:00"));
    const b = await put("o2", await plain({ r: 20, g: 10, b: 0 }, "2027:04:02 22:00:00"));
    await processSubmission({ userId: ana, originalUrl: a, previewUrl: a }, deps(async () => bull({ kind: "person", identity: "Bull at night" })));
    const r = await processSubmission({ userId: rodri, originalUrl: b, previewUrl: b }, deps(async () => bull({ kind: "person", identity: "Bull at dusk" })));
    expect(r.status).toBe("accepted");
  });
});

describe("points", () => {
  const photo = () => fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:04:01 10:00:00", offset: "+11:00" });

  it("stores the AI's 1–5 points on an accepted sighting", async () => {
    const u = await put("o1", await photo());
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u }, deps(async () => bull({ points: 5 })));
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, r.id!));
    expect(row).toMatchObject({ status: "accepted", points: 5 });
  });

  it("clamps odd AI points into 1–5 (Review Focus 1)", async () => {
    const { clampPoints } = await import("@/lib/game/pipeline");
    expect([7, 2.6, 0, -3, Number.NaN, "4"].map(clampPoints)).toEqual([5, 3, 1, 1, 1, 4]);
    const u = await put("o1", await photo());
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u }, deps(async () => bull({ points: 9 })));
    expect((await db.select().from(schema.submissions).where(eq(schema.submissions.id, r.id!)))[0].points).toBe(5);
  });

  it("rejects Argentina things with no football link, with no points", async () => {
    const u = await put("o1", await photo());
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u }, deps(async () => bull({
      counts: false, kind: "none", points: 0, flags: { ...okFlags, not_football: true }, reason: "A plain Argentine flag on an embassy — no football, no points.",
    })));
    expect(r).toMatchObject({ status: "rejected", reason: "A plain Argentine flag on an embassy — no football, no points." });
    expect((await db.select().from(schema.submissions))[0].points).toBeNull();
  });

  it("rejects a verdict that says it counts but names no kind", async () => {
    const u = await put("o1", await photo());
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u }, deps(async () => bull({ kind: "none" })));
    expect(r.status).toBe("rejected");
  });
});

describe("what the AI judges (review #1)", () => {
  it("judges a HEIC original from the original itself, not the browser preview", async () => {
    fixturesYear();
    const { dHash, hamming } = await import("@/lib/judge/hash");
    const heic = fs.readFileSync("tests/fixtures/iphone-bull.heic");
    const otherImage = fs.readFileSync("tests/fixtures/PHOTO-2026-08-28-10-06-22.jpg");
    const o = await put("o1", heic);
    const p = await put("p1", otherImage);
    let judged: Buffer | null = null;
    await processSubmission({ userId: ana, originalUrl: o, previewUrl: p }, deps(async (jpeg) => { judged = jpeg; return bull(); }));
    const real = await dHash(fs.readFileSync("tests/fixtures/PHOTO-2026-08-27-18-05-27.jpg"));
    expect(hamming(await dHash(judged!), real)).toBeLessThanOrEqual(6);
  });

  it("rejects an original that can't be decoded instead of trusting the preview", async () => {
    const exifOnly = await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:04:01 10:00:00" });
    const dqt = exifOnly.indexOf(Buffer.from([0xff, 0xdb]));
    const broken = Buffer.concat([exifOnly.subarray(0, dqt), Buffer.alloc(5000, 7)]);
    const o = await put("o1", broken);
    const p = await put("p1", fs.readFileSync("tests/fixtures/PHOTO-2026-08-28-10-06-22.jpg"));
    const judge = vi.fn();
    const r = await processSubmission({ userId: ana, originalUrl: o, previewUrl: p }, deps(judge));
    expect(r).toMatchObject({ status: "rejected", reason: "Couldn't read this photo file. Upload the original from your camera roll." });
    expect(judge).not.toHaveBeenCalled();
  });
});

describe("AI names a group that doesn't exist (review #2)", () => {
  it("still makes a call: starts a new group under the AI's name and flags it for the admin to see", async () => {
    await db.insert(schema.identities).values({ kind: "thing", label: "Osborne bull", status: "awarded" });
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:10 09:00:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u },
      deps(async () => bull({ identity: "Osborne Bull silhouette", matches_existing: "Osborne Bull (roadside)" })));
    expect(r.status).toBe("accepted");
    expect(await db.select().from(schema.identities)).toHaveLength(2);
    const [row] = await db.select().from(schema.submissions);
    expect(row.flags).toContain("ai_unmatched_group");
  });
});

describe("stored preview (review #6)", () => {
  it("stores the exact JPEG the AI judged as the photo's preview", async () => {
    fixturesYear();
    const o = await put("o1", fs.readFileSync("tests/fixtures/iphone-bull.heic"));
    let judged: Buffer | null = null;
    let stored: Buffer | null = null;
    const d: PipelineDeps = {
      ...deps(async (jpeg) => { judged = jpeg; return bull(); }),
      storePreview: async (_userId, jpeg) => { stored = jpeg; return "preview-url"; },
    };
    const r = await processSubmission({ userId: ana, originalUrl: o }, d);
    expect(stored).toBe(judged);
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, r.id!));
    expect(row.previewUrl).toBe("preview-url");
  });
});

describe("videos", () => {
  const clip = "tests/fixtures/iphone-clip.mov";
  const forwarded = "tests/fixtures/whatsapp-clip.mp4";
  function videoDeps(judgeVideo: PipelineDeps["judgeVideo"], stored: Buffer[] = []): PipelineDeps {
    return {
      db,
      judge: async () => { throw new Error("photo judge must not be used for videos"); },
      fetchBlob: async () => { throw new Error("videos must not be downloaded whole"); },
      videoSource: async (url) => url,
      videoSize: async (url) => fs.statSync(url).size,
      judgeVideo,
      storePreview: async (_u, jpeg) => { stored.push(jpeg); return `preview-${stored.length}`; },
    };
  }
  const videoBull = (best = 2) => ({ kind: "verdict" as const, result: { ...(bull().kind === "verdict" ? (bull() as { result: JudgeResult }).result : ({} as JudgeResult)), kind: "person" as const, identity: "Black bull in a paddock", best_frame: best } });

  it("judges an iPhone clip from its stills, scores it, and uses the best still as the thumbnail", async () => {
    fixturesYear();
    let seen = 0;
    const stored: Buffer[] = [];
    const r = await processSubmission({ userId: ana, originalUrl: clip, media: "video" }, videoDeps(async (frames) => { seen = frames.length; return videoBull(2); }, stored));
    expect(seen).toBe(10);
    expect(r.status).toBe("accepted");
    const [row] = await db.select().from(schema.submissions);
    expect(row).toMatchObject({ media: "video", make: "Apple", model: "iPhone 15 Pro", previewUrl: "preview-1" });
    expect(row.durationS).toBeCloseTo(31, 0);
    expect(row.takenAtUtc!.toISOString()).toBe("2026-03-15T04:24:46.000Z");
    const [ident] = await db.select().from(schema.identities);
    expect(ident).toMatchObject({ status: "awarded", winnerSubmissionId: r.id });
  });

  it("rejects a forwarded clip with no recording date, without asking the AI", async () => {
    const judgeVideo = vi.fn();
    const r = await processSubmission({ userId: ana, originalUrl: forwarded, media: "video" }, videoDeps(judgeVideo));
    expect(r.status).toBe("rejected");
    expect(r.reason).toMatch(/No recording date/);
    expect(judgeVideo).not.toHaveBeenCalled();
  });

  it("rejects the same video uploaded twice", async () => {
    fixturesYear();
    await processSubmission({ userId: ana, originalUrl: clip, media: "video" }, videoDeps(async () => videoBull()));
    const r = await processSubmission({ userId: rodri, originalUrl: clip, media: "video" }, videoDeps(async () => videoBull()));
    expect(r).toMatchObject({ status: "rejected", reason: "This exact video was already submitted by ana." });
  });

  it("rejects a file that isn't a video", async () => {
    const r = await processSubmission({ userId: ana, originalUrl: "tests/fixtures/PHOTO-2026-08-27-18-05-27.jpg", media: "video" }, videoDeps(vi.fn()));
    expect(r).toMatchObject({ status: "rejected", reason: "Couldn't read this video. Upload the original from your camera roll." });
  });
});

describe("the AI always makes the call", () => {
  it("an unsure 'cow' verdict is a no point (the player can appeal), not a wait", async () => {
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:02:22 16:07:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u }, deps(async () => bull({
      counts: false, kind: "none", flags: { ...okFlags, not_football: true, ambiguous: true },
      reason: "The darker one in the distance might be a young bull, but it's too far to confirm.",
    })));
    expect(r.status).toBe("rejected");
    expect(r.reason).not.toMatch(/admin/);
  });

  it("still rejects a screen photo even if the AI is unsure about the animal", async () => {
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:02:22 16:07:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u }, deps(async () => bull({
      flags: { ...okFlags, screen_photo: true, ambiguous: true }, reason: "That's a laptop screen.",
    })));
    expect(r.status).toBe("rejected");
  });
});

describe("the AI always makes the call (more)", () => {
  it("an unsure 'bull' verdict scores", async () => {
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:05:06 10:36:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u }, deps(async () => bull({ flags: { ...okFlags, ambiguous: true } })));
    expect(r.status).toBe("accepted");
  });
});

describe("rejudgeWaiting (retroactive)", () => {
  it("re-judges photos left waiting and settles old waiting groups to the earliest photo", async () => {
    const { rejudgeWaiting } = await import("@/lib/game/rejudge");
    const preview = await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2027:06:13 18:47:00" });
    blobs.set("prev-1", preview);
    const [waiting] = await db.insert(schema.submissions).values({
      userId: ana, originalUrl: "orig-1", previewUrl: "prev-1", sha256: "w1", status: "pending",
      reason: "Unsure. The admin will make the final call.", takenAtUtc: new Date("2027-06-13T08:47:40Z"), flags: ["ai_ambiguous"], dhash: "0f0f0f0f0f0f0f0f",
    }).returning();
    const [grp] = await db.insert(schema.identities).values({ kind: "thing", label: "Red Bull logo", status: "pending" }).returning();
    const [late] = await db.insert(schema.submissions).values({ userId: ana, originalUrl: "a", previewUrl: "a", sha256: "g1", status: "accepted", reason: "r", identityId: grp.id, takenAtUtc: new Date("2027-05-02T00:00:00Z") }).returning();
    const [early] = await db.insert(schema.submissions).values({ userId: rodri, originalUrl: "b", previewUrl: "b", sha256: "g2", status: "accepted", reason: "r", identityId: grp.id, takenAtUtc: new Date("2027-05-01T00:00:00Z") }).returning();
    void late;

    const judged: Buffer[] = [];
    const result = await rejudgeWaiting({ ...deps(async (jpeg) => { judged.push(jpeg); return bull({ counts: false, kind: "none", flags: { ...okFlags, not_football: true }, reason: "Highland cattle don't score." }); }) });
    expect(judged).toHaveLength(1);
    expect(result).toMatchObject({ rejudged: 1, groupsSettled: 1 });
    const [w] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, waiting.id));
    expect(w).toMatchObject({ status: "rejected", reason: "Highland cattle don't score.", flags: [] });
    const [g] = await db.select().from(schema.identities).where(eq(schema.identities.id, grp.id));
    expect(g).toMatchObject({ status: "awarded", winnerSubmissionId: early.id });
  });
});
