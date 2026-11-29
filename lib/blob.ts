import "server-only";
import { get } from "@vercel/blob";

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
