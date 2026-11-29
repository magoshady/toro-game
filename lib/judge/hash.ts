import { createHash } from "node:crypto";
import sharp from "sharp";

export const SAME_IMAGE_MAX_DISTANCE = 4;

export const sha256 = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");

/** 64-bit difference hash: 9×8 greyscale, each pixel compared with its right neighbour. */
export async function dHash(image: Buffer): Promise<string> {
  const px = await sharp(image).rotate().greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits = (bits << 1n) | (px[y * 9 + x] > px[y * 9 + x + 1] ? 1n : 0n);
    }
  }
  return bits.toString(16).padStart(16, "0");
}

export function hamming(a: string, b: string): number {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

/** A hash with almost no set (or unset) bits comes from a featureless image and can't identify it. */
export function isInformativeHash(h: string): boolean {
  const ones = hamming(h, "0000000000000000");
  return ones > 6 && ones < 58;
}
