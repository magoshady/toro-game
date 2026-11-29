import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { issueSignedToken } from "@vercel/blob";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth/session";
import { verifyTicket } from "@/lib/game/clock";

const ALLOWED = ["image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"];
const MAX_BYTES = 60 * 1024 * 1024;

/**
 * Issues a short-lived presigned upload URL for one photo.
 * Works with Vercel's OIDC-connected Blob stores (no BLOB_READ_WRITE_TOKEN needed).
 */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadPresignedBody;
  try {
    const json = await handleUploadPresigned({
      body,
      request,
      getSignedToken: async (pathname, clientPayload) => {
        const user = await currentUser();
        if (!user) throw new Error("Not logged in");
        const { ticket } = JSON.parse(clientPayload ?? "{}") as { ticket?: string };
        if (!ticket || !(await verifyTicket(ticket, user.id, new Date()))) throw new Error("Game closed");
        if (!pathname.startsWith(`u${user.id}/`)) throw new Error("Bad path");
        const token = await issueSignedToken({
          pathname, operations: ["put"], allowedContentTypes: ALLOWED, maximumSizeInBytes: MAX_BYTES,
          validUntil: Date.now() + 30 * 60 * 1000,
        });
        return { token, urlOptions: { allowedContentTypes: ALLOWED, maximumSizeInBytes: MAX_BYTES } };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
