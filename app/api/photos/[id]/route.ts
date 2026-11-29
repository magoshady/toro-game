import { eq } from "drizzle-orm";
import { get } from "@vercel/blob";
import { currentUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { getResultsRevealed } from "@/lib/game/settings";
import { presignedGet } from "@/lib/blob";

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
  const wantsOriginal = new URL(request.url).searchParams.get("v") === "original";
  // Videos are big: send the browser to a short-lived signed link instead of streaming through this function.
  if (wantsOriginal && s.media === "video") return Response.redirect(await presignedGet(s.originalUrl, 60), 302);
  const variant = wantsOriginal ? s.originalUrl : s.previewUrl;
  const blob = await get(variant, { access: "private" });
  if (!blob || blob.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(blob.stream, {
    headers: { "content-type": blob.blob.contentType, "cache-control": "private, max-age=3600" },
  });
}
