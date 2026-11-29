"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { makePreview } from "@/lib/client/preview";

type Item = {
  key: string;
  name: string;
  thumb?: string;
  stage: "queued" | "preparing" | "uploading" | "checking" | "done" | "error";
  status?: "accepted" | "pending" | "rejected";
  reason?: string;
};

const safe = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);

export function UploadQueue({ userId }: { userId: number }) {
  const [items, setItems] = useState<Item[]>([]);
  const busy = useRef(false);
  const queue = useRef<{ key: string; file: File }[]>([]);

  const patch = (key: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));

  async function processOne(key: string, file: File) {
    try {
      patch(key, { stage: "preparing" });
      const preview = await makePreview(file);
      patch(key, { thumb: URL.createObjectURL(preview) });

      const t = await fetch("/api/upload-ticket", { method: "POST" });
      if (!t.ok) throw new Error((await t.json()).error ?? "Could not start upload");
      const { ticket } = await t.json();
      const clientPayload = JSON.stringify({ ticket });

      patch(key, { stage: "uploading" });
      const original = await upload(`u${userId}/${safe(file.name)}`, file, {
        access: "private", handleUploadUrl: "/api/upload", clientPayload, multipart: file.size > 8 * 1024 * 1024,
      });
      const previewBlob = await upload(`u${userId}/preview-${safe(file.name)}.jpg`, preview, {
        access: "private", handleUploadUrl: "/api/upload", clientPayload, contentType: "image/jpeg",
      });

      patch(key, { stage: "checking" });
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ originalUrl: original.url, previewUrl: previewBlob.url, ticket }),
      });
      const body = await res.json().catch(() => ({ error: res.status === 504 ? "The judge took too long — try this photo again." : "Something went wrong — try again." }));
      if (!res.ok) throw new Error(body.error ?? "Something went wrong");
      patch(key, { stage: "done", status: body.status, reason: body.reason });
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
    queue.current.push(...added);
    void drain();
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="cursor-pointer rounded-2xl border-2 border-dashed border-toro-bull bg-white p-8 text-center hover:bg-toro-neon/10">
        <input type="file" accept="image/*,.heic,.heif" multiple className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
        <span className="font-display text-4xl block">SNAP IT IN</span>
        <span className="text-sm text-black/60">Tap to choose photos (originals from your camera roll). You can pick several.</span>
      </label>
      <ul className="flex flex-col gap-3">
        {items.map((it) => <QueueRow key={it.key} item={it} />)}
      </ul>
    </div>
  );
}

function QueueRow({ item }: { item: Item }) {
  const chip =
    item.stage === "done"
      ? item.status === "accepted"
        ? ["POINT!", "bg-toro-neon text-toro-black"]
        : item.status === "pending"
          ? ["WAITING FOR ADMIN", "bg-amber-300 text-toro-black"]
          : ["NO POINT", "bg-toro-rec text-white"]
      : item.stage === "error"
        ? ["ERROR", "bg-toro-rec text-white"]
        : [{ queued: "QUEUED", preparing: "PREPARING", uploading: "UPLOADING", checking: "JUDGING…" }[item.stage], "bg-black/10 text-black"];
  return (
    <li className="flex gap-3 items-center rounded-xl bg-white p-3 shadow-sm">
      {item.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.thumb} alt="" className="h-16 w-16 rounded-lg object-cover" />
      ) : (
        <div className="h-16 w-16 rounded-lg bg-black/5" />
      )}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold truncate">{item.name}</div>
        {item.reason && <p className="text-sm text-black/70">{item.reason}</p>}
      </div>
      <span className={`font-display text-lg px-3 py-1 rounded-full whitespace-nowrap ${chip[1]}`}>{chip[0]}</span>
    </li>
  );
}
