import { spawn } from "node:child_process";
import ffmpegStatic from "ffmpeg-static";
import sharp from "sharp";
import { EDITING_SOFTWARE, PHONE_MAKES } from "./constants";
import type { MetaResult, MetaFlag } from "./metadata";
import { GAME_YEAR } from "@/lib/game/year";

export const MAX_VIDEO_SECONDS = 90;
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
export const VIDEO_FRAMES = 10;
const FRAME_EDGE = 1024;

export type VideoFlag = MetaFlag | "video_no_device";
export type VideoMetaResult =
  | { ok: false; reason: string }
  | (Omit<Extract<MetaResult, { ok: true }>, "flags"> & { flags: VideoFlag[] });

const ffmpegPath = () => {
  if (!ffmpegStatic) throw new Error("ffmpeg binary not available");
  return ffmpegStatic as unknown as string;
};

function run(args: string[], timeoutMs = 60_000): Promise<{ code: number | null; stdout: Buffer; stderr: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath(), args, { stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let err = "";
    const timer = setTimeout(() => p.kill("SIGKILL"), timeoutMs);
    p.stdout.on("data", (d: Buffer) => out.push(d));
    p.stderr.on("data", (d: Buffer) => { err += d.toString(); });
    p.on("error", (e) => { clearTimeout(timer); reject(e); });
    p.on("close", (code) => { clearTimeout(timer); resolve({ code, stdout: Buffer.concat(out), stderr: err }); });
  });
}

/** Reads the container's own metadata and duration. `src` is a file path or an http(s) URL (read with range requests). */
export async function probeVideo(src: string): Promise<{ hasVideo: boolean; durationS: number; tags: Record<string, string> }> {
  const { stderr } = await run(["-hide_banner", "-i", src], 30_000);
  const input = stderr.split(/\n(?=Output #|Stream mapping)/)[0];
  const hasVideo = /Stream #\d+:\d+.*: Video:/.test(input) && !/Video: (mjpeg|png|bmp|gif|webp)/.test(input);
  const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(input);
  const durationS = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;
  const tags: Record<string, string> = {};
  // Container-level "Metadata:" block sits right under "Input #0" (before the first Stream line).
  const header = input.split(/\n\s*Stream #/)[0];
  for (const m of header.matchAll(/^\s{4}([\w.:-]+)\s*:\s?(.*)$/gm)) {
    if (m[1] !== "Duration") tags[m[1].trim()] = m[2].trim();
  }
  return { hasVideo, durationS, tags };
}

/** `n` JPEG stills spread evenly across the clip (skipping the very start and end). */
export async function extractFrames(src: string, durationS: number, n = VIDEO_FRAMES): Promise<Buffer[]> {
  const times = Array.from({ length: n }, (_, i) => ((i + 0.5) * durationS) / n);
  const grab = async (t: number) => {
    const { stdout } = await run(
      ["-hide_banner", "-loglevel", "error", "-ss", t.toFixed(2), "-i", src, "-frames:v", "1",
        "-vf", `scale='if(gt(iw,ih),min(${FRAME_EDGE},iw),-2)':'if(gt(iw,ih),-2,min(${FRAME_EDGE},ih))'`,
        "-f", "image2pipe", "-vcodec", "mjpeg", "-q:v", "4", "pipe:1"],
      45_000,
    );
    if (!stdout.length) return null;
    return sharp(stdout).jpeg({ quality: 82 }).toBuffer();
  };
  const frames: (Buffer | null)[] = [];
  for (let i = 0; i < times.length; i += 4) frames.push(...(await Promise.all(times.slice(i, i + 4).map(grab))));
  return frames.filter((f): f is Buffer => f !== null);
}

function parseIso6709(v: string): { lat: number; lng: number } | null {
  const m = /^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/.exec(v);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}

export function evaluateVideoMetadata(
  probe: { tags: Record<string, string>; durationS: number },
  ctx: { playerKnownModels: string[] },
): VideoMetaResult {
  const t = probe.tags;
  if (probe.durationS > MAX_VIDEO_SECONDS) {
    return { ok: false, reason: "Videos can be up to 90 seconds — trim it in your Photos app and upload again." };
  }

  // Local recording time: iPhone writes it with its UTC offset; otherwise use creation_time (UTC) in Sydney time.
  const local = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})([+-]\d{2}):?(\d{2})$/.exec(t["com.apple.quicktime.creationdate"] ?? "");
  let takenAtUtc: Date | null = null;
  let localIso = "";
  let localTime = "";
  if (local) {
    const [, y, mo, d, h, mi, s, oh, om] = local;
    const off = (Number(oh) * 60 + Math.sign(Number(oh) || 1) * Number(om)) * 60_000;
    takenAtUtc = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) - off);
    localIso = `${y}-${mo}-${d}`;
    localTime = `${h}:${mi}:${s}`;
  } else if (t.creation_time && !t.creation_time.startsWith("1904") && !t.creation_time.startsWith("1970")) {
    takenAtUtc = new Date(t.creation_time);
    if (!Number.isNaN(takenAtUtc.getTime())) {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
      }).formatToParts(takenAtUtc);
      const p = (k: string) => parts.find((x) => x.type === k)!.value;
      localIso = `${p("year")}-${p("month")}-${p("day")}`;
      localTime = `${p("hour")}:${p("minute")}:${p("second")}`;
    } else takenAtUtc = null;
  }
  if (!takenAtUtc) {
    return { ok: false, reason: "No recording date in the video — looks like a download, screen recording or chat-forwarded copy. Upload the original from your camera roll." };
  }
  if (!localIso.startsWith(String(GAME_YEAR))) {
    return { ok: false, reason: `Recorded on ${localIso} — only videos recorded in ${GAME_YEAR} count.` };
  }

  const tool = `${t["com.apple.quicktime.software"] ?? ""} ${t.software ?? ""} ${t.comment ?? ""}`.toLowerCase();
  const VIDEO_EDITORS: Record<string, string> = { ...EDITING_SOFTWARE, capcut: "CapCut", inshot: "InShot", imovie: "iMovie", premiere: "Premiere", "final cut": "Final Cut", splice: "Splice", vn: "VN" };
  for (const [needle, name] of Object.entries(VIDEO_EDITORS)) {
    if (new RegExp(`\\b${needle}\\b`).test(tool)) return { ok: false, reason: `Edited with ${name} — only unedited originals count.` };
  }
  if (/^lavf/i.test(t.encoder ?? "")) return { ok: false, reason: "This video was re-encoded by an app — only unedited originals count." };

  const make = (t["com.apple.quicktime.make"] ?? t["com.android.manufacturer"] ?? t.make ?? "").trim();
  const model = (t["com.apple.quicktime.model"] ?? t["com.android.model"] ?? t.model ?? "").trim();
  const flags: VideoFlag[] = [];
  // iOS Safari re-saves picked videos and drops make/model/location, but keeps its own recording-time tag:
  // that tag is good evidence of an iPhone original, so only flag clips that have neither.
  if (!make || !model) { if (!local) flags.push("video_no_device"); }
  else {
    if (!PHONE_MAKES.some((p) => make.toLowerCase().includes(p))) flags.push("non_phone_make");
    if (ctx.playerKnownModels.length > 0 && !ctx.playerKnownModels.includes(`${make} ${model}`)) flags.push("new_device_for_player");
  }
  const loc = parseIso6709(t["com.apple.quicktime.location.ISO6709"] ?? t.location ?? "");
  return {
    ok: true, takenAtLocal: `${localIso} ${localTime}`, takenAtUtc, make, model,
    lat: loc?.lat ?? null, lng: loc?.lng ?? null, flags,
  };
}
