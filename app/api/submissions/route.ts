import { NextResponse } from "next/server";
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
  const { originalUrl, previewUrl, ticket } = (await request.json()) as { originalUrl?: string; previewUrl?: string; ticket?: string };
  if (!ticket || !(await verifyTicket(ticket, user.id, new Date()))) {
    return NextResponse.json({ error: "Game closed" }, { status: 403 });
  }
  if (!originalUrl || !previewUrl || !blobBelongsTo(originalUrl, user.id) || !blobBelongsTo(previewUrl, user.id)) {
    return NextResponse.json({ error: "Bad upload" }, { status: 400 });
  }
  try {
    const result = await processSubmission(
    { userId: user.id, originalUrl, previewUrl },
    { db: getDb(), fetchBlob, judge: (jpeg, labels) => judgePhoto(jpeg, labels) },
    );
    return NextResponse.json(result);
  } catch (e) {
    console.error("submission failed", e);
    return NextResponse.json({ error: "Something went wrong judging this photo — try again." }, { status: 500 });
  }
}
