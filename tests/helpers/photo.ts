import sharp from "sharp";

/** Builds a JPEG with real EXIF, like a phone original. Each colour seed yields a different pattern. */
export async function fakePhonePhoto(opts: {
  make?: string; model?: string; dateTimeOriginal?: string; offset?: string; software?: string;
  width?: number; height?: number; colour?: { r: number; g: number; b: number };
} = {}): Promise<Buffer> {
  const { width = 400, height = 300, colour = { r: 120, g: 60, b: 40 } } = opts;
  const seed = colour.r * 65536 + colour.g * 256 + colour.b + 1;
  const w = 16, h = 12;
  const raw = Buffer.alloc(w * h * 3);
  let x = seed >>> 0;
  for (let i = 0; i < raw.length; i++) {
    x = (Math.imul(x ^ (x >>> 15), 2246822519) + 3266489917 + i) >>> 0;
    raw[i] = x & 0xff;
  }
  const IFD0: Record<string, string> = {};
  if (opts.make) IFD0.Make = opts.make;
  if (opts.model) IFD0.Model = opts.model;
  if (opts.software) IFD0.Software = opts.software;
  const IFD2: Record<string, string> = {};
  if (opts.dateTimeOriginal) IFD2.DateTimeOriginal = opts.dateTimeOriginal;
  if (opts.offset) IFD2.OffsetTimeOriginal = opts.offset;
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } })
    .resize(width, height, { kernel: "nearest" })
    .jpeg()
    .withExif({ IFD0, IFD2 })
    .toBuffer();
}
