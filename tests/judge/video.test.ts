import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { probeVideo, evaluateVideoMetadata, extractFrames, MAX_VIDEO_SECONDS } from "@/lib/judge/video";

const ctx = { playerKnownModels: [] as string[] };
const iphoneTags = {
  "com.apple.quicktime.make": "Apple", "com.apple.quicktime.model": "iPhone 15 Pro",
  "com.apple.quicktime.creationdate": "2026-03-15T15:24:46+1100", "com.apple.quicktime.software": "18.2",
};

describe("probeVideo (real ffmpeg)", () => {
  it("reads duration and iPhone tags from a .mov", async () => {
    const p = await probeVideo("tests/fixtures/iphone-clip.mov");
    expect(p.hasVideo).toBe(true);
    expect(p.durationS).toBeCloseTo(31, 0);
    expect(p.tags["com.apple.quicktime.model"]).toBe("iPhone 15 Pro");
  });

  it("rejects a file that isn't a video", async () => {
    await expect(probeVideo("tests/fixtures/PHOTO-2026-08-27-18-05-27.jpg")).resolves.toMatchObject({ hasVideo: false });
  });
});

describe("extractFrames (real ffmpeg)", () => {
  it("pulls 10 JPEG stills spread across the clip, long edge ≤ 1024", async () => {
    const frames = await extractFrames("tests/fixtures/iphone-clip.mov", 31, 10);
    expect(frames).toHaveLength(10);
    const meta = await sharp(frames[0]).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(1024);
  });
});

describe("evaluateVideoMetadata", () => {
  it("accepts an iPhone clip from 2026 and converts the local time to UTC", () => {
    const r = evaluateVideoMetadata({ tags: iphoneTags, durationS: 31 }, ctx);
    expect(r).toMatchObject({ ok: true, make: "Apple", model: "iPhone 15 Pro", flags: [] });
    if (r.ok) expect(r.takenAtUtc.toISOString()).toBe("2026-03-15T04:24:46.000Z");
  });

  it("reads the location", () => {
    const r = evaluateVideoMetadata({ tags: { ...iphoneTags, "com.apple.quicktime.location.ISO6709": "-33.7305+151.0063+050.000/" }, durationS: 31 }, ctx);
    expect(r).toMatchObject({ ok: true, lat: -33.7305, lng: 151.0063 });
  });

  it("rejects a clip recorded in 2025 (local date)", () => {
    const r = evaluateVideoMetadata({ tags: { ...iphoneTags, "com.apple.quicktime.creationdate": "2025-12-31T23:30:00+1100" }, durationS: 31 }, ctx);
    expect(r).toEqual({ ok: false, reason: "Recorded on 2025-12-31 — only videos recorded in 2026 count." });
  });

  it("falls back to creation_time (UTC) and judges the year in Sydney time", () => {
    const r = evaluateVideoMetadata({ tags: { creation_time: "2025-12-31T13:30:00.000000Z", "com.apple.quicktime.make": "Apple", "com.apple.quicktime.model": "iPhone 15 Pro" }, durationS: 31 }, ctx);
    expect(r.ok).toBe(true);
  });

  it("rejects a clip with no recording date", () => {
    expect(evaluateVideoMetadata({ tags: {}, durationS: 10 }, ctx)).toEqual({
      ok: false, reason: "No recording date in the video — looks like a download, screen recording or chat-forwarded copy. Upload the original from your camera roll.",
    });
  });

  it("rejects clips that are too long", () => {
    const r = evaluateVideoMetadata({ tags: iphoneTags, durationS: MAX_VIDEO_SECONDS + 5 }, ctx);
    expect(r).toEqual({ ok: false, reason: "Videos can be up to 90 seconds — trim it in your Photos app and upload again." });
  });

  it("rejects videos exported from an editing app", () => {
    const r = evaluateVideoMetadata({ tags: { ...iphoneTags, "com.apple.quicktime.software": "CapCut 12.1" }, durationS: 31 }, ctx);
    expect(r).toEqual({ ok: false, reason: "Edited with CapCut — only unedited originals count." });
  });

  it("rejects a re-encoded copy (ffmpeg / Lavf encoder)", () => {
    const r = evaluateVideoMetadata({ tags: { ...iphoneTags, encoder: "Lavf60.3.100" }, durationS: 31 }, ctx);
    expect(r).toEqual({ ok: false, reason: "This video was re-encoded by an app — only unedited originals count." });
  });

  it("accepts a dated clip with no phone info but flags it for the admin", () => {
    const r = evaluateVideoMetadata({ tags: { creation_time: "2026-04-01T02:00:00.000000Z" }, durationS: 20 }, ctx);
    expect(r).toMatchObject({ ok: true, make: "", model: "", flags: ["video_no_device"] });
  });
});

describe("iOS browser re-saves videos (real case)", () => {
  it("doesn't flag an iPhone clip that lost make/model but kept its iPhone recording time", () => {
    const r = evaluateVideoMetadata({
      tags: { creation_time: "2026-11-29T21:19:59.000000Z", "com.apple.quicktime.creationdate": "2026-02-22T13:07:32+08:00", major_brand: "qt" },
      durationS: 16.64,
    }, ctx);
    expect(r).toMatchObject({ ok: true, flags: [] });
    if (r.ok) expect(r.takenAtUtc.toISOString()).toBe("2026-02-22T05:07:32.000Z");
  });
});
