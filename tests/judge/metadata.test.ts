import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { readMetadata, evaluateMetadata, inAppCameraMeta, NO_CAMERA_REASON } from "@/lib/judge/metadata";
import { fakePhonePhoto } from "../helpers/photo";

const ctx = { playerKnownModels: [] as string[] };
const iphone = { Make: "Apple", Model: "iPhone 15 Pro" };

describe("readMetadata + evaluateMetadata", () => {
  const fixtures = fs.readdirSync("tests/fixtures").filter((f) => f.startsWith("PHOTO-"));
  it.each(fixtures)("rejects WhatsApp copy %s for missing camera metadata", async (f) => {
    const tags = await readMetadata(fs.readFileSync(path.join("tests/fixtures", f)));
    expect(evaluateMetadata(tags, ctx)).toEqual({ ok: false, reason: NO_CAMERA_REASON });
  });

  it("rejects a screenshot PNG", async () => {
    const tags = await readMetadata(fs.readFileSync("tests/fixtures/screenshot.png"));
    expect(evaluateMetadata(tags, ctx)).toEqual({ ok: false, reason: NO_CAMERA_REASON });
  });

  it("reads a real phone JPEG end to end", async () => {
    const buf = await fakePhonePhoto({ make: "Apple", model: "iPhone 15 Pro", dateTimeOriginal: "2027:03:14 10:00:00", offset: "+11:00" });
    const r = evaluateMetadata(await readMetadata(buf), ctx);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.takenAtUtc.toISOString()).toBe("2027-03-13T23:00:00.000Z");
  });
});

describe("evaluateMetadata", () => {
  it("accepts an iPhone photo with no GPS (Review Focus 1)", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:03:14 10:00:00", OffsetTimeOriginal: "+11:00" }, ctx);
    expect(r).toMatchObject({ ok: true, make: "Apple", model: "iPhone 15 Pro", lat: null, lng: null, flags: [] });
    if (r.ok) expect(r.takenAtUtc.toISOString()).toBe("2027-03-13T23:00:00.000Z");
  });

  it("requires date taken", () => {
    expect(evaluateMetadata({ ...iphone }, ctx)).toEqual({
      ok: false, reason: "No 'date taken' in the photo. Upload the original from your camera roll.",
    });
  });

  it("accepts 00:30 on 1 Jan 2027 Sydney even though UTC is 2026 (Review Focus 2)", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:01:01 00:30:00", OffsetTimeOriginal: "+11:00" }, ctx);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.takenAtUtc.toISOString()).toBe("2026-12-31T13:30:00.000Z");
  });

  it("rejects 23:30 on 31 Dec 2026 local", () => {
    expect(evaluateMetadata({ ...iphone, DateTimeOriginal: "2026:12:31 23:30:00", OffsetTimeOriginal: "+11:00" }, ctx)).toEqual({
      ok: false, reason: "Taken on 2026-12-31 — only photos taken in 2027 count.",
    });
  });

  it("rejects 2028", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2028:01:02 09:00:00" }, ctx);
    expect(r).toEqual({ ok: false, reason: "Taken on 2028-01-02 — only photos taken in 2027 count." });
  });

  it("assumes Sydney time when there is no offset and no GPS time", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:07:01 12:00:00" }, ctx);
    if (!r.ok) throw new Error(r.reason);
    expect(r.takenAtUtc.toISOString()).toBe("2027-07-01T02:00:00.000Z"); // AEST +10 in July
  });

  it("uses GPS time (UTC) when there is no offset", () => {
    const r = evaluateMetadata(
      { ...iphone, DateTimeOriginal: "2027:07:01 14:00:00", GPSDateStamp: "2027:07:01", GPSTimeStamp: [12, 0, 5] },
      ctx,
    );
    if (!r.ok) throw new Error(r.reason);
    expect(r.takenAtUtc.toISOString()).toBe("2027-07-01T12:00:05.000Z");
  });

  it("keeps GPS position when present", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:05:01 10:00:00", latitude: -33.86, longitude: 151.2 }, ctx);
    expect(r).toMatchObject({ ok: true, lat: -33.86, lng: 151.2 });
  });

  it("rejects photos edited in Photoshop", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:03:14 10:00:00", Software: "Adobe Photoshop 26.0" }, ctx);
    expect(r).toEqual({ ok: false, reason: "Edited with Photoshop — only unedited originals count." });
  });

  it("rejects XMP CreatorTool from an editing app", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:03:14 10:00:00", CreatorTool: "Snapseed 3.0" }, ctx);
    expect(r).toEqual({ ok: false, reason: "Edited with Snapseed — only unedited originals count." });
  });

  it("allows iOS firmware as Software", () => {
    expect(evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:03:14 10:00:00", Software: "18.2" }, ctx).ok).toBe(true);
  });

  it("rejects photos marked AI-generated", () => {
    const r = evaluateMetadata(
      { ...iphone, DateTimeOriginal: "2027:03:14 10:00:00", DigitalSourceType: "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" },
      ctx,
    );
    expect(r).toEqual({ ok: false, reason: "Marked as AI-generated." });
  });

  it("rejects an embedded AI marker found in the file bytes", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:03:14 10:00:00", _aiMarker: true }, ctx);
    expect(r).toEqual({ ok: false, reason: "Marked as AI-generated." });
  });

  it("flags a non-phone camera without rejecting", () => {
    const r = evaluateMetadata({ Make: "Canon", Model: "EOS R6", DateTimeOriginal: "2027:03:14 10:00:00" }, ctx);
    expect(r).toMatchObject({ ok: true, flags: ["non_phone_make"] });
  });

  it("flags a phone the player has never used before", () => {
    const r = evaluateMetadata(
      { Make: "samsung", Model: "SM-S928B", DateTimeOriginal: "2027:03:14 10:00:00" },
      { playerKnownModels: ["Apple iPhone 15 Pro"] },
    );
    expect(r).toMatchObject({ ok: true, flags: ["new_device_for_player"] });
  });

  it("does not flag a known phone", () => {
    const r = evaluateMetadata({ ...iphone, DateTimeOriginal: "2027:03:14 10:00:00" }, { playerKnownModels: ["Apple iPhone 15 Pro"] });
    expect(r).toMatchObject({ ok: true, flags: [] });
  });
});

describe("inAppCameraMeta", () => {
  it("dates a game-camera shot by when it was taken, in Sydney time", () => {
    const r = inAppCameraMeta(new Date("2027-03-01T02:30:00Z"));
    expect(r).toMatchObject({ ok: true, takenAtLocal: "2027-03-01 13:30:00", make: "", model: "", lat: null, lng: null, flags: [] });
  });
  it("refuses a shot outside the game year", () => {
    expect(inAppCameraMeta(new Date("2026-12-31T12:00:00Z"))).toMatchObject({ ok: false });
  });
});
