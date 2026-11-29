import sharp from "sharp";

/** Builds a JPEG with real EXIF, like a phone original. */
export async function fakePhonePhoto(opts: {
  make?: string; model?: string; dateTimeOriginal?: string; offset?: string; software?: string;
  width?: number; height?: number; colour?: { r: number; g: number; b: number };
} = {}): Promise<Buffer> {
  const { width = 400, height = 300, colour = { r: 120, g: 60, b: 40 } } = opts;
  const IFD0: Record<string, string> = {};
  if (opts.make) IFD0.Make = opts.make;
  if (opts.model) IFD0.Model = opts.model;
  if (opts.software) IFD0.Software = opts.software;
  const IFD2: Record<string, string> = {};
  if (opts.dateTimeOriginal) IFD2.DateTimeOriginal = opts.dateTimeOriginal;
  if (opts.offset) IFD2.OffsetTimeOriginal = opts.offset;
  return sharp({ create: { width, height, channels: 3, background: colour } })
    .jpeg()
    .withExif({ IFD0, IFD2 })
    .toBuffer();
}
