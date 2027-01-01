import exifr from "exifr";
import { PHONE_MAKES, EDITING_SOFTWARE } from "./constants";
import { zonedToUtc, sydneyLocalString } from "@/lib/time";
import { GAME_YEAR } from "@/lib/game/year";

export type MetaFlag = "non_phone_make" | "new_device_for_player";
export type MetaResult =
  | { ok: false; reason: string }
  | {
      ok: true; takenAtLocal: string; takenAtUtc: Date; make: string; model: string;
      lat: number | null; lng: number | null; flags: MetaFlag[];
    };
type Tags = Record<string, unknown>;

export const NO_CAMERA_REASON =
  "No camera metadata — looks like a screenshot, download or chat-forwarded copy. Upload the original from your camera roll, or shoot it with 📸 Take a photo in the game.";

const AI_MARKERS = /trainedalgorithmicmedia|compositesynthetic/i;

/** Parses EXIF/XMP from the original file. Adds `_aiMarker` if AI provenance text is embedded anywhere (C2PA/XMP). */
export async function readMetadata(original: Buffer): Promise<Tags> {
  let tags: Tags = {};
  try {
    tags = ((await exifr.parse(original, {
      tiff: true, exif: true, gps: true, xmp: true, iptc: false, mergeOutput: true, reviveValues: false,
    })) as Tags | undefined) ?? {};
  } catch {
    tags = {};
  }
  if (AI_MARKERS.test(original.toString("latin1"))) tags._aiMarker = true;
  return tags;
}

const finiteOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());

function parseExifDate(v: string) {
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(v);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  return { y, mo, d, h, mi, s, iso: `${m[1]}-${m[2]}-${m[3]}` };
}

function offsetMinutes(v: string): number | null {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(v);
  if (!m) return null;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

function gpsUtc(tags: Tags): Date | null {
  const date = str(tags.GPSDateStamp);
  const time = tags.GPSTimeStamp;
  const dm = /^(\d{4})[:-](\d{2})[:-](\d{2})$/.exec(date);
  if (!dm || !Array.isArray(time) || time.length < 3) return null;
  const [h, mi, s] = time.map(Number);
  return new Date(Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), h, mi, Math.floor(s)));
}

/**
 * A photo taken with the game's own camera button. Phones strip everything from those shots (no make, model, date or GPS),
 * so the moment it was taken stands in for the date; where comes from the phone's location. The AI judge still checks it.
 */
export function inAppCameraMeta(takenAtUtc: Date): MetaResult {
  if (Number(sydneyLocalString(takenAtUtc).slice(0, 4)) !== GAME_YEAR) {
    return { ok: false, reason: `Only photos taken in ${GAME_YEAR} count.` };
  }
  // Empty make/model on purpose: keeps "new phone for this player" checks about real cameras only.
  return { ok: true, takenAtLocal: sydneyLocalString(takenAtUtc), takenAtUtc, make: "", model: "", lat: null, lng: null, flags: [] };
}

export function evaluateMetadata(tags: Tags, ctx: { playerKnownModels: string[] }): MetaResult {
  const make = str(tags.Make);
  const model = str(tags.Model);
  if (!make || !model) return { ok: false, reason: NO_CAMERA_REASON };

  const local = parseExifDate(str(tags.DateTimeOriginal));
  if (!local) return { ok: false, reason: "No 'date taken' in the photo. Upload the original from your camera roll." };
  if (local.y !== GAME_YEAR) return { ok: false, reason: `Taken on ${local.iso} — only photos taken in ${GAME_YEAR} count.` };

  const tool = `${str(tags.Software)} ${str(tags.CreatorTool)}`.toLowerCase();
  for (const [needle, name] of Object.entries(EDITING_SOFTWARE)) {
    if (tool.includes(needle)) return { ok: false, reason: `Edited with ${name} — only unedited originals count.` };
  }

  if (tags._aiMarker === true || AI_MARKERS.test(str(tags.DigitalSourceType))) {
    return { ok: false, reason: "Marked as AI-generated." };
  }

  const off = offsetMinutes(str(tags.OffsetTimeOriginal));
  const takenAtUtc =
    off !== null
      ? new Date(Date.UTC(local.y, local.mo - 1, local.d, local.h, local.mi, local.s) - off * 60_000)
      : gpsUtc(tags) ?? zonedToUtc(local.y, local.mo, local.d, local.h, local.mi, local.s);

  const flags: MetaFlag[] = [];
  if (!PHONE_MAKES.some((p) => make.toLowerCase().includes(p))) flags.push("non_phone_make");
  const device = `${make} ${model}`;
  if (ctx.playerKnownModels.length > 0 && !ctx.playerKnownModels.includes(device)) flags.push("new_device_for_player");

  // Some phones (or Android's photo picker) leave a GPS block with no coordinates in it; exifr then gives NaN.
  const lat = finiteOrNull(tags.latitude);
  const lng = finiteOrNull(tags.longitude);

  return {
    ok: true,
    takenAtLocal: `${local.iso} ${String(local.h).padStart(2, "0")}:${String(local.mi).padStart(2, "0")}:${String(local.s).padStart(2, "0")}`,
    takenAtUtc, make, model, lat, lng, flags,
  };
}
