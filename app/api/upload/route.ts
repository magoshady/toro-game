import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth/session";
import { verifyTicket } from "@/lib/game/clock";

export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const user = await currentUser();
        if (!user) throw new Error("Not logged in");
        const { ticket } = JSON.parse(clientPayload ?? "{}") as { ticket?: string };
        if (!ticket || !(await verifyTicket(ticket, user.id, new Date()))) throw new Error("Game closed");
        if (!pathname.startsWith(`u${user.id}/`)) throw new Error("Bad path");
        return {
          allowedContentTypes: ["image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"],
          maximumSizeInBytes: 60 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
