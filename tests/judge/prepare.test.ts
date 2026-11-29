import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { preparePreview } from "@/lib/judge/prepare";

describe("preparePreview (Review Focus 4)", () => {
  it("shrinks a 4000×3000 photo to a ≤1568px JPEG under 5MB", async () => {
    const noise = Buffer.alloc(4000 * 3000 * 3);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24;
    const big = await sharp(noise, { raw: { width: 4000, height: 3000, channels: 3 } }).png().toBuffer();
    const out = await preparePreview(big);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width!, meta.height!)).toBe(1568);
    expect(out.length).toBeLessThan(5_000_000);
  });

  it("does not enlarge small images", async () => {
    const small = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#4cc45a" } }).png().toBuffer();
    const meta = await sharp(await preparePreview(small)).metadata();
    expect([meta.width, meta.height]).toEqual([300, 200]);
  });
});
