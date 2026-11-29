import sharp from "sharp";

const MAX_EDGE = 1568;

/** JPEG for display and for Claude: auto-rotated, long edge ≤ 1568px, well under 5MB. */
export async function preparePreview(input: Buffer): Promise<Buffer> {
  let quality = 85;
  for (;;) {
    const out = await sharp(input)
      .rotate()
      .resize(MAX_EDGE, MAX_EDGE, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality })
      .toBuffer();
    if (out.length < 4_500_000 || quality <= 40) return out;
    quality -= 15;
  }
}
