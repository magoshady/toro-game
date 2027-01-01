import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { currentUser } from "@/lib/auth/session";
import { verifyTicket } from "@/lib/game/clock";
import { processSubmission } from "@/lib/game/pipeline";
import { judgePhoto, judgeVideo } from "@/lib/judge/ai";
import { fetchBlob, blobBelongsTo, presignedGet, blobSize } from "@/lib/blob";
import { getDb } from "@/lib/db";
import { parseDeviceFix } from "@/lib/game/device-location";

export const maxDuration = 300;

const VIDEO_EXT = /\.(mov|mp4|m4v|3gp)$/i;

/** When the phone says the in-app shot was taken, if that's plausible (just now); otherwise now. */
function captureTime(v: unknown): Date {
  const now = Date.now();
  const t = typeof v === "string" ? new Date(v).getTime() : NaN;
  return Number.isFinite(t) && t <= now + 60_000 && t >= now - 10 * 60_000 ? new Date(t) : new Date(now);
}

export async function POST(request: Request) {
  const receivedAt = new Date();
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const { originalUrl, ticket, deviceFix, inAppCamera, capturedAt } = (await request.json()) as {
    originalUrl?: string; ticket?: string; deviceFix?: unknown; inAppCamera?: unknown; capturedAt?: unknown;
  };
  if (!ticket || !(await verifyTicket(ticket, user.id, new Date()))) {
    return NextResponse.json({ error: "Game closed" }, { status: 403 });
  }
  if (!originalUrl || !blobBelongsTo(originalUrl, user.id)) {
    return NextResponse.json({ error: "Bad upload" }, { status: 400 });
  }
  const media = VIDEO_EXT.test(new URL(originalUrl).pathname) ? "video" : "photo";
  try {
    const result = await processSubmission(
      { userId: user.id, originalUrl, media, deviceFix: parseDeviceFix(deviceFix), inAppCamera: inAppCamera === true ? { capturedAt: captureTime(capturedAt) } : null,
        receivedAt, userAgent: request.headers.get("user-agent") },
      {
        db: getDb(),
        fetchBlob,
        judge: (jpeg, labels) => judgePhoto(jpeg, labels),
        judgeVideo: (frames, labels) => judgeVideo(frames, labels),
        videoSource: (url) => presignedGet(url),
        videoSize: blobSize,
        storePreview: async (userId, jpeg) =>
          (await put(`u${userId}/preview-${randomUUID()}.jpg`, jpeg, { access: "private", contentType: "image/jpeg" })).url,
      },
    );
    return NextResponse.json(result);
  } catch (e) {
    console.error("submission failed", e);
    return NextResponse.json({ error: "Something went wrong judging this — try again." }, { status: 500 });
  }
}
