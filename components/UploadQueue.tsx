"use client";

import { useEffect, useRef, useState } from "react";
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
  noLocation?: boolean;
  /** Waiting for the admin's check before it scores. */
  held?: boolean;
};

/** camera: taken with the game's own camera button. */
type Job = { key: string; file: File; camera: boolean };
type Fix = { lat: number; lng: number; accuracyM: number; at: string };
type LocState = "unknown" | "ok" | "denied" | "unavailable";

/** Remembered on this phone (not a cookie): the player has allowed location here before, and has seen the tip on keeping it allowed. */
const LOC_OK_KEY = "alb-location-ok";
const LOC_TIP_KEY = "alb-location-tip-seen";
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const isIOS = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);

/** Asks the phone where it is. Photos taken with the camera from a web page carry no GPS, so this is how they get a location. */
function getFix(): Promise<{ fix: Fix | null; state: LocState }> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return Promise.resolve({ fix: null, state: "unavailable" });
  // The browser's own timeout doesn't run while the permission question is on screen, so don't wait forever.
  const giveUp = new Promise<{ fix: Fix | null; state: LocState }>((resolve) => setTimeout(() => resolve({ fix: null, state: "unavailable" }), 30_000));
  const ask = new Promise<{ fix: Fix | null; state: LocState }>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({
        fix: { lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy, at: new Date(p.timestamp || Date.now()).toISOString() },
        state: "ok",
      }),
      (err) => resolve({ fix: null, state: err.code === err.PERMISSION_DENIED ? "denied" : "unavailable" }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
  return Promise.race([ask, giveUp]);
}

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
  const queue = useRef<Job[]>([]);
  const fileStore = useRef(new Map<string, Job>());
  const fixes = useRef(new Map<string, Promise<{ fix: Fix | null; state: LocState }>>());
  const [locState, setLocState] = useState<LocState>("unknown");
  const [allowedBefore, setAllowedBefore] = useState(false);
  const [showTip, setShowTip] = useState(false);

  useEffect(() => {
    // Nothing here asks for location: the phone only asks when a photo is sent. This just reads what's already known.
    setAllowedBefore(store.get(LOC_OK_KEY) === "1");
    navigator.permissions?.query({ name: "geolocation" as PermissionName })
      .then((p) => { if (p.state === "denied") setLocState("denied"); else if (p.state === "granted") setLocState("ok"); })
      .catch(() => {});
  }, []);

  function noteLocation(state: LocState) {
    setLocState(state);
    if (state !== "ok") return;
    store.set(LOC_OK_KEY, "1");
    setAllowedBefore(true);
    // iPhones ask again each visit unless the site is set to Allow; say how, once.
    if (isIOS() && store.get(LOC_TIP_KEY) !== "1") setShowTip(true);
  }

  const patch = (key: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));

  async function processOne({ key, file, camera }: Job) {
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
      const loc = await (fixes.current.get(key) ?? getFix());
      noteLocation(loc.state);
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          originalUrl: original.url, ticket, deviceFix: loc.fix,
          ...(camera ? { inAppCamera: true, capturedAt: new Date(file.lastModified || Date.now()).toISOString() } : {}),
        }),
      });
      const body = await res.json().catch(() => ({ error: res.status === 504 ? "The judge took too long — try this photo again." : "Something went wrong — try again." }));
      if (!res.ok) throw new Error(body.error ?? "Something went wrong");
      patch(key, { stage: "done", status: body.status, reason: body.reason, points: body.points, alreadyScored: body.alreadyScored, noLocation: body.noLocation, held: body.held });
    } catch (e) {
      patch(key, { stage: "error", reason: (e as Error).message });
    }
  }

  async function drain() {
    if (busy.current) return;
    busy.current = true;
    while (queue.current.length) {
      await processOne(queue.current.shift()!);
    }
    busy.current = false;
  }

  function onFiles(files: FileList | null, camera = false) {
    if (!files?.length) return;
    const added: Job[] = Array.from(files).map((file) => ({ key: `${Date.now()}-${Math.random()}`, file, camera }));
    // One location reading per batch, taken now (right after the shot), while uploads run.
    const fix = getFix();
    added.forEach(({ key }) => fixes.current.set(key, fix));
    setItems((xs) => [...added.map(({ key, file }) => ({ key, name: file.name, stage: "queued" as const })), ...xs]);
    added.forEach((job) => fileStore.current.set(job.key, job));
    queue.current.push(...added);
    void drain();
  }

  function retry(key: string) {
    const job = fileStore.current.get(key);
    if (!job) return;
    patch(key, { stage: "queued", reason: undefined, status: undefined, points: undefined, alreadyScored: undefined, noLocation: undefined, held: undefined });
    queue.current.push(job);
    void drain();
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="cursor-pointer rounded-2xl bg-alb-gold p-6 text-center text-alb-navy shadow-sm active:scale-[0.99] transition">
        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { onFiles(e.target.files, true); e.target.value = ""; }} />
        <span className="font-display text-4xl block">📸 TAKE A PHOTO</span>
        <span className="text-sm text-alb-navy/70">{allowedBefore ? "Opens your camera." : "Opens your camera. Allow location when asked, so it counts where you took it."}</span>
      </label>
      <label className="cursor-pointer rounded-2xl border-2 border-dashed border-alb-celeste bg-white p-8 text-center hover:bg-alb-gold/10">
        <input type="file" accept="image/*,video/*,.heic,.heif,.mov,.mp4" multiple className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
        <span className="font-display text-4xl block">SEND A SIGHTING</span>
        <span className="text-sm text-black/60">Tap to choose photos or videos (originals from your camera roll, videos up to 90 s). You can pick several.</span>
      </label>
      {showTip && (
        <div className="rounded-xl bg-white p-3 text-sm text-alb-navy shadow-sm flex gap-3 items-start">
          <p className="flex-1">📍 Tired of Safari asking for your location? Tap <strong>aA</strong> in the address bar → Website Settings → Location → <strong>Allow</strong>. For the Home Screen app: Settings → Privacy &amp; Security → Location Services → Safari Websites → While Using the App.</p>
          <button className="underline shrink-0" onClick={() => { store.set(LOC_TIP_KEY, "1"); setShowTip(false); }}>Got it</button>
        </div>
      )}
      {locState === "denied" && (
        <p className="rounded-xl bg-amber-100 p-3 text-sm text-alb-navy">
          📍 Location is blocked for this site, so photos taken with the camera here will have no location. On iPhone: Settings → Privacy &amp; Security → Location Services → Safari Websites → While Using the App. On Android: tap the icon next to the address bar → Permissions → Location → Allow. Then reload.
        </p>
      )}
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
        : item.status === "pending" && item.held
          ? ["ADMIN CHECK", "bg-amber-300 text-alb-navy"]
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
        {item.noLocation && <p className="text-xs text-black/50">📍 No location saved for this one.</p>}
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
