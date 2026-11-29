import { describe, it, expect } from "vitest";
import fs from "node:fs";
import sharp from "sharp";
import { sha256, dHash, hamming, SAME_IMAGE_MAX_DISTANCE } from "@/lib/judge/hash";

const a = fs.readFileSync("tests/fixtures/PHOTO-2026-08-27-18-05-27.jpg");
const b = fs.readFileSync("tests/fixtures/PHOTO-2026-08-28-10-06-22.jpg");

describe("hashing", () => {
  it("sha256 is stable for identical bytes", () => {
    expect(sha256(Buffer.from(a))).toBe(sha256(a));
    expect(sha256(a)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("dHash is 16 hex chars", async () => {
    expect(await dHash(a)).toMatch(/^[0-9a-f]{16}$/);
  });

  it("re-encoded copy of the same image is within the same-image distance", async () => {
    const reencoded = await sharp(a).resize(600).jpeg({ quality: 70 }).toBuffer();
    expect(hamming(await dHash(a), await dHash(reencoded))).toBeLessThanOrEqual(SAME_IMAGE_MAX_DISTANCE);
  });

  it("different images are far apart", async () => {
    expect(hamming(await dHash(a), await dHash(b))).toBeGreaterThan(10);
  });

  it("hamming counts differing bits", () => {
    expect(hamming("0000000000000000", "000000000000000f")).toBe(4);
  });
});
