"use client";

import { useRef, useState } from "react";
import { uploadPresigned } from "@vercel/blob/client";

type Item = {
  key: string;
  name: string;
  thumb?: string;
  video?: boolean;
  progress?: number;
  stage: "queued" | "preparing" | "uploading" | "checking" | "done" | "error";
  status?: "accepted" | "pending" | "rejected";
  reason?: string;
  points?: number;
  alreadyScored?: boolean;
};

const safe = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
const MAX_VIDEO_MB = 500;
const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mov|mp4|m4v|3gp)$/i.test(f.name);
/** The server tells photos from videos by extension, so make sure videos have one. */
const uploadName = (f: File) => {
  const n = safe(f.name);
  if (isVideo(f) && !/\.(mov|mp4|m4v|3gp)$/i.test(n)) return `${n}.${f.type === "video/quicktime" ? "mov" : "mp4"}`;
  return n;
};

export function UploadQueue({ userId }: { userId: number }) {
  const [items, setItems] = useState<Item[]>([]);
  const busy = useRef(false);
  const queue = useRef<{ key: string; file: File }[]>([]);
  const fileStore = useRef(new Map<string, File>());

  const patch = (key: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));

  async function processOne(key: string, file: File) {
    try {
      if (/\.dng$/i.test(file.name) || /dng/i.test(file.type)) {
        throw new Error("RAW (DNG) photos can't be judged — turn off ProRAW for these shots, or export this one as JPEG.");
      }
      const video = isVideo(file);
      if (video && file.size > MAX_VIDEO_MB * 1024 * 1024) {
        throw new Error(`Videos can be up to ${MAX_VIDEO_MB} MB (about 90 seconds). Trim it in your Photos app and try again.`);
      }
      patch(key, { stage: "preparing", video, thumb: video ? undefined : URL.createObjectURL(file) });

      const t = await fetch("/api/upload-ticket", { method: "POST" });
      if (!t.ok) throw new Error((await t.json()).error ?? "Could not start upload");
      const { ticket } = await t.json();
      const clientPayload = JSON.stringify({ ticket });

      patch(key, { stage: "uploading" });
      const original = await uploadPresigned(`u${userId}/${crypto.randomUUID()}-${uploadName(file)}`, file, {
        access: "private", handleUploadUrl: "/api/upload", clientPayload, multipart: file.size > 8 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => patch(key, { progress: Math.round(percentage) }),
      });

      patch(key, { stage: "checking" });
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ originalUrl: original.url, ticket }),
      });
      const body = await res.json().catch(() => ({ error: res.status === 504 ? "The judge took too long — try this photo again." : "Something went wrong — try again." }));
      if (!res.ok) throw new Error(body.error ?? "Something went wrong");
      patch(key, { stage: "done", status: body.status, reason: body.reason, points: body.points, alreadyScored: body.alreadyScored });
    } catch (e) {
      patch(key, { stage: "error", reason: (e as Error).message });
    }
  }

  async function drain() {
    if (busy.current) return;
    busy.current = true;
    while (queue.current.length) {
      const next = queue.current.shift()!;
      await processOne(next.key, next.file);
    }
    busy.current = false;
  }

  function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const added = Array.from(files).map((file) => ({ key: `${Date.now()}-${Math.random()}`, file }));
    setItems((xs) => [...added.map(({ key, file }) => ({ key, name: file.name, stage: "queued" as const })), ...xs]);
    added.forEach(({ key, file }) => fileStore.current.set(key, file));
    queue.current.push(...added);
    void drain();
  }

  function retry(key: string) {
    const file = fileStore.current.get(key);
    if (!file) return;
    patch(key, { stage: "queued", reason: undefined, status: undefined, points: undefined, alreadyScored: undefined });
    queue.current.push({ key, file });
    void drain();
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="cursor-pointer rounded-2xl border-2 border-dashed border-alb-celeste bg-white p-8 text-center hover:bg-alb-gold/10">
        <input type="file" accept="image/*,video/*,.heic,.heif,.mov,.mp4" multiple className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
        <span className="font-display text-4xl block">SEND A SIGHTING</span>
        <span className="text-sm text-black/60">Tap to choose photos or videos (originals from your camera roll, videos up to 90 s). You can pick several.</span>
      </label>
      <ul className="flex flex-col gap-3">
        {items.map((it) => <QueueRow key={it.key} item={it} onRetry={() => retry(it.key)} />)}
      </ul>
    </div>
  );
}

const NO_RETRY = /Game closed|Game not open yet|RAW \(DNG\)|up to \d+ MB/;

function QueueRow({ item, onRetry }: { item: Item; onRetry: () => void }) {
  const chip =
    item.stage === "done"
      ? item.status === "accepted" && item.alreadyScored
        ? ["ALREADY SCORED", "bg-black/10 text-black"]
        : item.status === "accepted"
        ? [`+${item.points ?? 1} ${item.points === 1 || item.points == null ? "POINT" : "POINTS"}!`, "bg-alb-gold text-alb-navy alb-pop"]
        : item.status === "pending"
          ? ["JUDGE BUSY — WILL RETRY", "bg-amber-300 text-alb-navy"]
          : ["NO POINT", "bg-alb-red text-white"]
      : item.stage === "error"
        ? ["ERROR", "bg-alb-red text-white"]
        : [item.stage === "uploading" && item.progress != null ? `UPLOADING ${item.progress}%` : { queued: "QUEUED", preparing: "PREPARING", uploading: "UPLOADING", checking: item.video ? "WATCHING…" : "JUDGING…" }[item.stage], "bg-black/10 text-black"];
  return (
    <li className="flex gap-3 items-center rounded-xl bg-white p-3 shadow-sm">
      {item.video ? (
        <div className="h-16 w-16 rounded-lg bg-alb-navy text-alb-gold flex items-center justify-center text-2xl" aria-label="Video">▶</div>
      ) : item.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.thumb} alt="" className="h-16 w-16 rounded-lg object-cover bg-black/5" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
      ) : (
        <div className="h-16 w-16 rounded-lg bg-black/5" />
      )}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold truncate">{item.name}</div>
        {item.reason && <p className="text-sm text-black/70">{item.reason}</p>}
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <span className={`font-display text-lg px-3 py-1 rounded-full whitespace-nowrap ${chip[1]}`}>{chip[0]}</span>
        {item.stage === "error" && !NO_RETRY.test(item.reason ?? "") && (
          <button onClick={onRetry} className="rounded-full bg-alb-navy text-white px-3 py-1 text-sm font-semibold active:scale-95 transition">
            ↻ Retry
          </button>
        )}
      </div>
    </li>
  );
}
