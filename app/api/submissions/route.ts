import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { currentUser } from "@/lib/auth/session";
import { verifyTicket } from "@/lib/game/clock";
import { processSubmission } from "@/lib/game/pipeline";
import { judgePhoto } from "@/lib/judge/ai";
import { fetchBlob, blobBelongsTo } from "@/lib/blob";
import { getDb } from "@/lib/db";

export const maxDuration = 300;

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const { originalUrl, ticket } = (await request.json()) as { originalUrl?: string; ticket?: string };
  if (!ticket || !(await verifyTicket(ticket, user.id, new Date()))) {
    return NextResponse.json({ error: "Game closed" }, { status: 403 });
  }
  if (!originalUrl || !blobBelongsTo(originalUrl, user.id)) {
    return NextResponse.json({ error: "Bad upload" }, { status: 400 });
  }
  try {
    const result = await processSubmission(
      { userId: user.id, originalUrl },
      {
        db: getDb(),
        fetchBlob,
        judge: (jpeg, labels) => judgePhoto(jpeg, labels),
        storePreview: async (userId, jpeg) =>
          (await put(`u${userId}/preview-${randomUUID()}.jpg`, jpeg, { access: "private", contentType: "image/jpeg" })).url,
      },
    );
    return NextResponse.json(result);
  } catch (e) {
    console.error("submission failed", e);
    return NextResponse.json({ error: "Something went wrong judging this photo — try again." }, { status: 500 });
  }
}
