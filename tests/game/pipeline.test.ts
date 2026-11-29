import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import { eq } from "drizzle-orm";
import { processSubmission, type PipelineDeps } from "@/lib/game/pipeline";
import type { JudgeOutcome, JudgeResult } from "@/lib/judge/ai";
import { NO_CAMERA_REASON } from "@/lib/judge/metadata";
import { schema, type DB } from "@/lib/db";
import { freshDb } from "../helpers/db";
import { fakePhonePhoto } from "../helpers/photo";

const okFlags = { screen_photo: false, screenshot: false, ai_generated: false, cow_not_bull: false, ambiguous: false };
const bull = (over: Partial<JudgeResult> = {}): JudgeOutcome => ({
  kind: "verdict",
  result: { is_bull: true, kind: "logo", identity: "Osborne bull", matches_existing: null, flags: okFlags, confidence: 0.9, reason: "Osborne bull.", ...over },
});

let db: DB;
let ana: number;
let rodri: number;
let blobs: Map<string, Buffer>;

function deps(judge: (jpeg: Buffer, labels: string[]) => Promise<JudgeOutcome>): PipelineDeps {
  return { db, judge, fetchBlob: async (url) => blobs.get(url)! };
}

beforeEach(async () => {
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
    const url = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:04:01 10:00:00", offset: "+11:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: url, previewUrl: url }, deps(async () => bull()));
    expect(r.status).toBe("accepted");
    const [ident] = await db.select().from(schema.identities);
    expect(ident).toMatchObject({ label: "Osborne bull", status: "awarded", winnerSubmissionId: r.id });
  });

  it("stores exactly one row when the same photo is submitted twice at once (Review Focus 5)", async () => {
    const photo = await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:04:01 10:00:00" });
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
    const base = await sharp(gradient).jpeg().withExif({ IFD0: { Make: "Apple", Model: "iPhone 15" }, IFD2: { DateTimeOriginal: "2026:04:01 10:00:00" } }).toBuffer();
    const resaved = await sharp(gradient).jpeg({ quality: 60 }).withExif({ IFD0: { Make: "Apple", Model: "iPhone 15" }, IFD2: { DateTimeOriginal: "2026:04:01 10:00:01" } }).toBuffer();
    await processSubmission({ userId: ana, originalUrl: await put("o1", base), previewUrl: "o1" }, deps(async () => bull()));
    const r = await processSubmission({ userId: rodri, originalUrl: await put("o2", resaved), previewUrl: "o2" }, deps(async () => bull()));
    expect(r).toMatchObject({ status: "rejected", reason: "Same image as one already submitted by ana." });
  });

  it("holds a contested logo for the admin and suggests the earliest photo by UTC", async () => {
    const late = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:06:10 09:00:00", offset: "+10:00", colour: { r: 10, g: 10, b: 200 } }));
    const early = await put("o2", await fakePhonePhoto({ make: "Google", model: "Pixel 9", dateTimeOriginal: "2026:06:01 09:00:00", offset: "+02:00", colour: { r: 200, g: 200, b: 10 } }));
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
    expect(idents[0]).toMatchObject({ status: "pending", winnerSubmissionId: second.id });
  });

  it("keeps a single player's repeat of their own brand awarded to their earliest photo", async () => {
    const a = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:06:10 09:00:00", colour: { r: 10, g: 200, b: 10 } }));
    const b = await put("o2", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:03:10 09:00:00", colour: { r: 250, g: 0, b: 250 } }));
    const first = await processSubmission({ userId: ana, originalUrl: a, previewUrl: a }, deps(async () => bull()));
    const second = await processSubmission({ userId: ana, originalUrl: b, previewUrl: b }, deps(async () => bull({ matches_existing: "Osborne bull" })));
    const [ident] = await db.select().from(schema.identities);
    expect(ident).toMatchObject({ status: "awarded", winnerSubmissionId: second.id });
    expect(first.id).not.toBe(second.id);
  });

  it("rejects a cow with horns with the AI's reason", async () => {
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:06:10 09:00:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u },
      deps(async () => bull({ is_bull: false, kind: "none", flags: { ...okFlags, cow_not_bull: true }, reason: "That's a cow with horns." })));
    expect(r).toMatchObject({ status: "rejected", reason: "That's a cow with horns." });
    expect(await db.select().from(schema.identities)).toHaveLength(0);
  });

  it("sends AI failures to the admin review queue", async () => {
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:06:10 09:00:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u },
      deps(async () => ({ kind: "needs_review", why: "The AI judge was unavailable (529)." })));
    expect(r).toMatchObject({ status: "pending" });
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, r.id!));
    expect(row.identityId).toBeNull();
  });

  it("gives each live bull photo its own point", async () => {
    const a = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:06:10 09:00:00", colour: { r: 1, g: 2, b: 3 } }));
    const b = await put("o2", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:06:11 09:00:00", colour: { r: 255, g: 255, b: 255 } }));
    const live = bull({ kind: "live_bull", identity: "Black bull in a paddock" });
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
    const a = await put("o1", await plain({ r: 5, g: 5, b: 5 }, "2026:04:01 22:00:00"));
    const b = await put("o2", await plain({ r: 20, g: 10, b: 0 }, "2026:04:02 22:00:00"));
    await processSubmission({ userId: ana, originalUrl: a, previewUrl: a }, deps(async () => bull({ kind: "live_bull", identity: "Bull at night" })));
    const r = await processSubmission({ userId: rodri, originalUrl: b, previewUrl: b }, deps(async () => bull({ kind: "live_bull", identity: "Bull at dusk" })));
    expect(r.status).toBe("accepted");
  });
});

describe("what the AI judges (review #1)", () => {
  it("judges a HEIC original from the original itself, not the browser preview", async () => {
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
    const exifOnly = await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:04:01 10:00:00" });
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
  it("holds the photo for the admin instead of auto-awarding a new group", async () => {
    await db.insert(schema.identities).values({ kind: "logo", label: "Osborne bull", status: "awarded" });
    const u = await put("o1", await fakePhonePhoto({ make: "Apple", model: "iPhone 15", dateTimeOriginal: "2026:06:10 09:00:00" }));
    const r = await processSubmission({ userId: ana, originalUrl: u, previewUrl: u },
      deps(async () => bull({ identity: "Osborne Bull silhouette", matches_existing: "Osborne Bull (roadside)" })));
    expect(r.status).toBe("pending");
    expect(await db.select().from(schema.identities)).toHaveLength(1);
    const [row] = await db.select().from(schema.submissions);
    expect(row.flags).toContain("ai_unmatched_group");
  });
});

describe("stored preview (review #6)", () => {
  it("stores the exact JPEG the AI judged as the photo's preview", async () => {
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
