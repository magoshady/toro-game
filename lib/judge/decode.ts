import sharp from "sharp";
import { preparePreview } from "./prepare";

/** ISO-BMFF HEIF brands used by phones (iPhone: heic/heix/mif1). */
export function isHeicBytes(buf: Buffer): boolean {
  if (buf.length < 12 || buf.toString("latin1", 4, 8) !== "ftyp") return false;
  return /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(buf.toString("latin1", 8, 12));
}

/** JPEG made from the ORIGINAL file (never the browser preview), or null if it can't be decoded. */
export async function originalToJpeg(original: Buffer): Promise<Buffer | null> {
  try {
    return await preparePreview(original);
  } catch {
    if (!isHeicBytes(original)) return null;
  }
  try {
    const { default: decode } = (await import("heic-decode")) as unknown as {
      default: (o: { buffer: Buffer }) => Promise<{ width: number; height: number; data: Uint8ClampedArray }>;
    };
    const img = await decode({ buffer: original });
    const raw = await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
      raw: { width: img.width, height: img.height, channels: 4 },
    }).jpeg().toBuffer();
    return await preparePreview(raw);
  } catch {
    return null;
  }
}
