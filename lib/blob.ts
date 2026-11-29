import "server-only";
import { get, head, issueSignedToken, presignUrl } from "@vercel/blob";

export async function fetchBlob(url: string): Promise<Buffer> {
  const res = await get(url, { access: "private" });
  if (!res || res.statusCode !== 200) throw new Error("Photo not found in storage");
  return Buffer.from(await new Response(res.stream).arrayBuffer());
}

/** Blob pathnames are `u<userId>/...`; reject URLs that point elsewhere. */
export function blobBelongsTo(url: string, userId: number): boolean {
  try {
    const u = new URL(url);
    return u.hostname.endsWith(".blob.vercel-storage.com") && u.pathname.startsWith(`/u${userId}/`);
  } catch {
    return false;
  }
}

const pathnameOf = (url: string) => decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));

/** Short-lived signed GET link for a private blob (lets ffmpeg range-read a video, or a browser play it). */
export async function presignedGet(url: string, minutes = 15): Promise<string> {
  const pathname = pathnameOf(url);
  const token = await issueSignedToken({ pathname, operations: ["get"], validUntil: Date.now() + minutes * 60_000 });
  const { presignedUrl } = await presignUrl(token, { operation: "get", pathname, access: "private" });
  return presignedUrl;
}

export async function blobSize(url: string): Promise<number> {
  return (await head(url)).size;
}
