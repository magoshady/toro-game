import { distanceMetres } from "./identities";
import type { DeviceFix } from "./device-location";
import { EDITING_SOFTWARE } from "@/lib/judge/constants";

/**
 * Signs that a photo's data was edited or isn't what it claims. Nothing here rejects a photo: each sign is a flag on the
 * admin card, and a camera-roll photo with any of them waits in Review instead of scoring straight away.
 * Shots taken with the game's own camera button still score straight away (their time and place come from the phone just now).
 */
export type TamperFlag =
  | "far_from_phone"
  | "old_photo"
  | "future_time"
  | "edit_app"
  | "date_changed"
  | "gps_time_mismatch"
  | "camera_mismatch"
  | "sent_from_computer"
  | "same_image_as_rejected"
  | "looks_like_another_photo";

export const TAMPER_FLAGS: readonly TamperFlag[] = [
  "far_from_phone", "old_photo", "future_time", "edit_app", "date_changed", "gps_time_mismatch",
  "camera_mismatch", "sent_from_computer", "same_image_as_rejected", "looks_like_another_photo",
];
/** Put on a camera-roll photo the AI accepted but that carries a tamper flag: it waits for the admin, and re-judging leaves it alone. */
export const HELD_FLAG = "held_for_review";
export const HELD_REASON = "Looks good to the judge. An admin will check this one before it scores.";

/** Photo GPS further than this from where the phone was when it was sent… */
export const FAR_FROM_PHONE_METRES = 2_000;
/** …plus this much for every minute between taking and sending (about 60 km/h, so a photo from the train isn't flagged). */
export const TRAVEL_METRES_PER_MINUTE = 1_000;
/** A camera-roll photo taken longer ago than this before it was sent. Also the most head start its own date can claim. */
export const OLD_PHOTO_HOURS = 3;
/** Dated later than it was sent (a phone clock moved forward, or an edited date). */
export const FUTURE_PHOTO_MINUTES = 10;
/** "Date taken" more than this away from the file's other dates (created, modified, GPS clock). */
export const DATE_MISMATCH_MINUTES = 60;
/** Image hashes this close to another photo (but not close enough to be rejected as the same image). */
export const LOOKALIKE_MAX_DISTANCE = 8;

export type Checks = {
  flags: TamperFlag[];
  /** When the server got it (null when the caller didn't say, e.g. scripts and tests: then no time checks). */
  receivedAt: string | null;
  /** The time used for "first photo wins". */
  rankAt: string | null;
  /** Taken with the game's camera button: time and place from the phone just now. */
  trusted: boolean;
  distanceKm?: number;
  allowedKm?: number;
  ageHours?: number;
  tool?: string;
  ua?: string;
  dateGapMinutes?: number;
  dupOf?: { id: number; who: string; rejected: boolean };
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Photo GPS vs where the phone was when the player sent it. */
export function locationCheck(
  file: { lat: number | null; lng: number | null },
  takenAtUtc: Date | null,
  fix: DeviceFix | null | undefined,
  maxAccuracyM = 1_000,
): { flag: boolean; distanceKm?: number; allowedKm?: number } {
  if (file.lat == null || file.lng == null || !fix || fix.accuracyM > maxAccuracyM) return { flag: false };
  const d = distanceMetres(file.lat, file.lng, fix.lat, fix.lng);
  const gapMin = takenAtUtc ? Math.max(0, (new Date(fix.at).getTime() - takenAtUtc.getTime()) / 60_000) : 0;
  const allowed = FAR_FROM_PHONE_METRES + fix.accuracyM + TRAVEL_METRES_PER_MINUTE * gapMin;
  return { flag: d > allowed, distanceKm: round1(d / 1000), allowedKm: round1(allowed / 1000) };
}

/** Photo's own date vs when the server got it. */
export function timeCheck(takenAtUtc: Date | null, receivedAt: Date, trusted: boolean) {
  const flags: TamperFlag[] = [];
  if (!takenAtUtc) return { flags, rankAt: null as Date | null, ageHours: undefined as number | undefined };
  const ageMs = receivedAt.getTime() - takenAtUtc.getTime();
  if (!trusted && ageMs > OLD_PHOTO_HOURS * 3_600_000) flags.push("old_photo");
  if (!trusted && -ageMs > FUTURE_PHOTO_MINUTES * 60_000) flags.push("future_time");
  // A camera-roll photo's date is only its word: it can't put itself more than 3 hours ahead of when it was sent.
  const floor = receivedAt.getTime() - OLD_PHOTO_HOURS * 3_600_000;
  const rankAt = trusted ? takenAtUtc : new Date(Math.max(takenAtUtc.getTime(), floor));
  return { flags, rankAt, ageHours: round1(ageMs / 3_600_000) };
}

/** Apps that edit photos or rewrite their date/location. Those in EDITING_SOFTWARE are rejected outright before this runs. */
const EDIT_TRACES = [
  "exiftool", "exif editor", "exifeditor", "exif pilot", "exifer", "exif eraser", "metapho", "photo exif", "viewexif",
  "photo investigator", "exif data", "metadata", "geotag", "geo tag", "gps photo", "location changer", "fake gps", "fake location",
  "adobe", "airbrush", "inshot", "polarr", "darkroom", "afterlight", "lightleap", "photoleap", "prequel", "youcam", "b612",
  "photoroom", "faceapp", "retouch", "lumii", "pixlr", "fotor", "photo editor", "photodirector", "capcut", "picmonkey",
];
const EDIT_FIELDS = ["Software", "CreatorTool", "ProcessingSoftware", "HistorySoftwareAgent", "HostComputer"];
/** XMP left behind by desktop editors (Photoshop/Lightroom keep an edit history or the original file's name). */
const EDIT_XMP_KEYS = ["History", "DerivedFrom", "PreservedFileName", "HistoryAction"];

function exifDate(v: unknown): number | null {
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(str(v));
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}
function offsetMinutes(v: unknown): number | null {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(str(v));
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : null;
}
function gpsUtc(tags: Record<string, unknown>): number | null {
  const dm = /^(\d{4})[:-](\d{2})[:-](\d{2})$/.exec(str(tags.GPSDateStamp));
  const t = tags.GPSTimeStamp;
  if (!dm || !Array.isArray(t) || t.length < 3) return null;
  const [h, mi, s] = t.map(Number);
  if (![h, mi, s].every(Number.isFinite)) return null;
  return Date.UTC(+dm[1], +dm[2] - 1, +dm[3], h, mi, Math.floor(s));
}

/** Editing apps named in the file, and "date taken" that disagrees with the file's other clocks. */
export function editTraces(tags: Record<string, unknown>): { flags: TamperFlag[]; tool?: string; dateGapMinutes?: number } {
  const flags: TamperFlag[] = [];
  let tool: string | undefined;
  for (const f of EDIT_FIELDS) {
    const v = str(tags[f]).toLowerCase();
    if (!v) continue;
    const hit = EDIT_TRACES.find((n) => v.includes(n)) ?? Object.keys(EDITING_SOFTWARE).find((n) => v.includes(n));
    if (hit) { tool = str(tags[f]).slice(0, 80); break; }
  }
  if (!tool) {
    const key = EDIT_XMP_KEYS.find((k) => tags[k] != null);
    if (key) tool = `desktop editor (XMP ${key})`;
  }
  if (tool) flags.push("edit_app");

  const taken = exifDate(tags.DateTimeOriginal);
  let gap = 0;
  if (taken != null) {
    for (const other of [exifDate(tags.CreateDate), exifDate(tags.ModifyDate)]) {
      if (other != null) gap = Math.max(gap, Math.abs(other - taken) / 60_000);
    }
  }
  if (gap > DATE_MISMATCH_MINUTES) flags.push("date_changed");

  const off = offsetMinutes(tags.OffsetTimeOriginal);
  const gps = gpsUtc(tags);
  let gpsGap = 0;
  if (taken != null && off != null && gps != null) {
    gpsGap = Math.abs(taken - off * 60_000 - gps) / 60_000;
    if (gpsGap > DATE_MISMATCH_MINUTES) flags.push("gps_time_mismatch");
  }
  const worst = Math.max(gap, gpsGap);
  return { flags, tool, ...(worst > DATE_MISMATCH_MINUTES ? { dateGapMinutes: Math.round(worst) } : {}) };
}

/** The camera named in the file vs the phone that sent it (its browser's user agent). */
export function deviceCheck(make: string, ua: string | null | undefined): TamperFlag[] {
  if (!ua) return [];
  const m = make.toLowerCase();
  const flags: TamperFlag[] = [];
  const ios = /iPhone|iPod|iPad/.test(ua);
  const android = /Android/.test(ua);
  if (m) {
    if (ios && !m.includes("apple")) flags.push("camera_mismatch");
    else if (android && m.includes("apple")) flags.push("camera_mismatch");
    else if (android && /\bSM-[A-Z0-9]|Samsung/i.test(ua) && !m.includes("samsung")) flags.push("camera_mismatch");
    else if (android && /\bPixel\b/.test(ua) && !m.includes("google")) flags.push("camera_mismatch");
  }
  // A Mac user agent can also be an iPad, so only Windows, ChromeOS and desktop Linux count as a computer.
  if (!ios && !android && /Windows NT|CrOS|X11; (Linux|Ubuntu|Fedora)/.test(ua)) flags.push("sent_from_computer");
  return flags;
}

export function isTamperFlag(f: string): f is TamperFlag {
  return (TAMPER_FLAGS as readonly string[]).includes(f);
}

/** A camera-roll photo with any tamper sign waits for the admin instead of scoring. */
export function shouldHold(flags: string[], metadata: Record<string, unknown> | null | undefined): boolean {
  return metadata?._capture !== "in_app_camera" && flags.some(isTamperFlag);
}

/** What each flag means, for the admin card. */
export function describeFlag(flag: string, c: Partial<Checks> | undefined): string {
  switch (flag) {
    case "far_from_phone": return `photo's location is ${c?.distanceKm ?? "?"} km from the phone (over ${c?.allowedKm ?? 2} km)`;
    case "old_photo": return `taken ${c?.ageHours ?? "3+"} h before it was sent`;
    case "future_time": return "dated later than it was sent";
    case "edit_app": return `edited with ${c?.tool ?? "an editing app"}`;
    case "date_changed": return `date taken differs from the file's other dates${c?.dateGapMinutes ? ` by ${c.dateGapMinutes} min` : ""}`;
    case "gps_time_mismatch": return `date taken doesn't match the GPS clock${c?.dateGapMinutes ? ` (${c.dateGapMinutes} min)` : ""}`;
    case "camera_mismatch": return "camera in the file doesn't match the phone that sent it";
    case "sent_from_computer": return "sent from a computer, not a phone";
    case "same_image_as_rejected": return `same picture as a rejected photo${c?.dupOf ? ` (#${c.dupOf.id} by ${c.dupOf.who})` : ""}`;
    case "looks_like_another_photo": return `looks like another photo${c?.dupOf ? ` (#${c.dupOf.id} by ${c.dupOf.who})` : ""}`;
    case HELD_FLAG: return "held for your check before it scores";
    case "non_phone_make": return "camera isn't a phone";
    case "new_device_for_player": return "new phone for this player";
    case "ai_unmatched_group": return "AI named a group that doesn't exist";
    case "video_no_device": return "video has no device info";
    default: return flag.replaceAll("_", " ");
  }
}

/** For photos sent before these checks: the signs that can still be read from what was saved. Shown only, never held. */
export function legacyFlags(s: { metadata: Record<string, unknown> | null; takenAtUtc: Date | null; createdAt: Date }): { flags: TamperFlag[]; checks: Partial<Checks> } {
  const meta = s.metadata ?? {};
  const trusted = meta._capture === "in_app_camera";
  const t = timeCheck(s.takenAtUtc ? new Date(s.takenAtUtc) : null, new Date(s.createdAt), trusted);
  const e = trusted ? { flags: [] as TamperFlag[] } : editTraces(meta);
  return { flags: [...t.flags, ...e.flags], checks: { ageHours: t.ageHours, tool: e.tool, dateGapMinutes: e.dateGapMinutes } };
}

export type DupHit = { flag: "same_image_as_rejected" | "looks_like_another_photo"; id: number; who: string; rejected: boolean };

/** Runs every check on one submission. `tags` is the photo's EXIF/XMP (null for videos). */
export function collectChecks(a: {
  tags: Record<string, unknown> | null; make: string; file: { lat: number | null; lng: number | null }; takenAtUtc: Date | null;
  fix: DeviceFix | null | undefined; receivedAt: Date | null; trusted: boolean; userAgent?: string | null; dup?: DupHit | null;
}): Checks {
  const loc = locationCheck(a.file, a.takenAtUtc, a.fix);
  const time = a.receivedAt ? timeCheck(a.takenAtUtc, a.receivedAt, a.trusted) : { flags: [] as TamperFlag[], rankAt: null, ageHours: undefined };
  const edits = a.trusted || !a.tags ? { flags: [] as TamperFlag[], tool: undefined, dateGapMinutes: undefined } : editTraces(a.tags);
  const all: TamperFlag[] = [
    ...(loc.flag ? (["far_from_phone"] as const) : []),
    ...time.flags, ...edits.flags, ...deviceCheck(a.make, a.userAgent),
    ...(a.dup ? [a.dup.flag] : []),
  ];
  return {
    flags: [...new Set(all)],
    receivedAt: a.receivedAt?.toISOString() ?? null,
    rankAt: time.rankAt?.toISOString() ?? null,
    trusted: a.trusted,
    ...(loc.distanceKm != null ? { distanceKm: loc.distanceKm, allowedKm: loc.allowedKm } : {}),
    ...(time.ageHours != null ? { ageHours: time.ageHours } : {}),
    ...(edits.tool ? { tool: edits.tool } : {}),
    ...(edits.dateGapMinutes ? { dateGapMinutes: edits.dateGapMinutes } : {}),
    ...(a.userAgent ? { ua: a.userAgent.slice(0, 200) } : {}),
    ...(a.dup ? { dupOf: { id: a.dup.id, who: a.dup.who, rejected: a.dup.rejected } } : {}),
  };
}
