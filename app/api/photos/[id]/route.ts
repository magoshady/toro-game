import sharp from "sharp";
import { eq } from "drizzle-orm";
import { get } from "@vercel/blob";
import { currentUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { getResultsRevealed } from "@/lib/game/settings";
import { presignedGet } from "@/lib/blob";

/** Widths the grids ask for (see components/MediaThumb.tsx). Anything else is rounded up to one of these. */
const THUMB_WIDTHS = [320, 640, 960];
/** A submission's stored images never change, so the browser may keep them (only for this signed-in viewer). */
const KEEP = "private, max-age=31536000, immutable";

/** Streams a stored photo to its owner, the admin, or anyone once results are revealed. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new Response("Not logged in", { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const [s] = await getDb().select().from(schema.submissions).where(eq(schema.submissions.id, id));
  if (!s) return new Response("Not found", { status: 404 });
  const allowed = s.userId === user.id || user.role === "admin" || (await getResultsRevealed());
  if (!allowed) return new Response("Forbidden", { status: 403 });
  const params = new URL(request.url).searchParams;
  const wantsOriginal = params.get("v") === "original";
  // Videos are big: send the browser to a short-lived signed link instead of streaming through this function.
  if (wantsOriginal && s.media === "video") return Response.redirect(await presignedGet(s.originalUrl, 60), 302);
  const variant = wantsOriginal ? s.originalUrl : s.previewUrl;
  const blob = await get(variant, { access: "private" });
  if (!blob || blob.statusCode !== 200) return new Response("Not found", { status: 404 });

  // Small WebP for grids: the judged JPEG is up to 1568px and ~1 MB, far more than a card needs.
  if (params.get("v") === "thumb") {
    const asked = Number(params.get("w")) || 640;
    const width = THUMB_WIDTHS.find((w) => w >= asked) ?? THUMB_WIDTHS[THUMB_WIDTHS.length - 1];
    try {
      const input = Buffer.from(await new Response(blob.stream).arrayBuffer());
      const webp = await sharp(input).rotate().resize(width, width, { fit: "cover", withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
      return new Response(new Uint8Array(webp), { headers: { "content-type": "image/webp", "cache-control": KEEP } });
    } catch {
      // Fall back to the full preview below if the image can't be resized.
      const again = await get(variant, { access: "private" });
      if (!again || again.statusCode !== 200) return new Response("Not found", { status: 404 });
      return new Response(again.stream, { headers: { "content-type": again.blob.contentType, "cache-control": KEEP } });
    }
  }

  return new Response(blob.stream, {
    headers: { "content-type": blob.blob.contentType, "cache-control": KEEP },
  });
}
