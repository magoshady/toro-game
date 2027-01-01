/** Where the phone was when the player sent a photo, from the browser's location (navigator.geolocation). */
export type DeviceFix = { lat: number; lng: number; accuracyM: number; at: string };

/** The phone's location only stands in for the photo's when the two moments are this close (a shot taken in the app is seconds old). */
export const DEVICE_FIX_MAX_GAP_MINUTES = 10;
/** Fixes vaguer than this (wifi/cell guesses) aren't good enough to place a sighting. */
export const DEVICE_FIX_MAX_ACCURACY_M = 1000;

export type LocationSource = "file" | "device";
export type ChosenLocation = {
  lat: number | null; lng: number | null; source: LocationSource | null;
  /** What to keep in the submission's metadata about where the location came from. */
  note: Record<string, unknown>;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Validates what the browser sent. Anything odd → no fix. */
export function parseDeviceFix(v: unknown, now = new Date()): DeviceFix | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const lat = num(o.lat), lng = num(o.lng), accuracyM = num(o.accuracyM);
  const at = typeof o.at === "string" ? new Date(o.at) : null;
  if (lat == null || lng == null || accuracyM == null || !at || Number.isNaN(at.getTime())) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || accuracyM < 0) return null;
  if (lat === 0 && lng === 0) return null;
  // A fix from the future or from long before this upload isn't this upload's.
  if (at.getTime() > now.getTime() + 5 * 60_000 || at.getTime() < now.getTime() - 60 * 60_000) return null;
  return { lat, lng, accuracyM: Math.round(accuracyM), at: at.toISOString() };
}

/** The photo's own GPS wins. Otherwise use the phone's fix, if it was taken at about the same moment and is precise enough. */
export function chooseLocation(file: { lat: number | null; lng: number | null }, takenAtUtc: Date | null, fix: DeviceFix | null | undefined): ChosenLocation {
  if (file.lat != null && file.lng != null) return { lat: file.lat, lng: file.lng, source: "file", note: { source: "file" } };
  if (!fix) return { lat: null, lng: null, source: null, note: { source: null, device: "none" } };
  const gapMin = takenAtUtc ? Math.abs(new Date(fix.at).getTime() - takenAtUtc.getTime()) / 60_000 : Infinity;
  const device = { ...fix, gapMinutes: Number.isFinite(gapMin) ? Math.round(gapMin * 10) / 10 : null };
  if (gapMin > DEVICE_FIX_MAX_GAP_MINUTES) return { lat: null, lng: null, source: null, note: { source: null, device, ignored: "photo taken too long before it was sent" } };
  if (fix.accuracyM > DEVICE_FIX_MAX_ACCURACY_M) return { lat: null, lng: null, source: null, note: { source: null, device, ignored: "phone location too vague" } };
  return { lat: fix.lat, lng: fix.lng, source: "device", note: { source: "device", device } };
}
