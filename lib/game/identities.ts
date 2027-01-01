import type { IdentityKind } from "@/lib/db/schema";

/**
 * takenAtUtc is the time used for ranking (a camera-roll photo's date can claim at most a 3-hour head start over when it was sent).
 * trusted: taken with the game's camera button, so its time comes from the phone just now. checked: sent since the tamper checks.
 */
export type Candidate = { submissionId: number; userId: number; takenAtUtc: Date; trusted?: boolean; checked?: boolean };

/** How close a game-camera shot has to be to an earlier camera-roll photo for the admin to decide who was first. */
export const TRUST_CLASH_MINUTES = 15;

/**
 * Earliest photo by UTC wins; an exact tie between different players is left to the admin.
 * Also left to the admin (clash): the earliest is a camera-roll photo (its date is only its own word) and another player
 * has a game-camera shot (time known) of the same thing within 15 minutes after it. Legacy photos never clash.
 */
export function suggestWinner(cands: Candidate[]): { winner: Candidate | null; tie: boolean; clash?: boolean } {
  if (cands.length === 0) return { winner: null, tie: false };
  const sorted = [...cands].sort((a, b) => a.takenAtUtc.getTime() - b.takenAtUtc.getTime() || a.submissionId - b.submissionId);
  const [first, second] = sorted;
  if (second && first.takenAtUtc.getTime() === second.takenAtUtc.getTime() && first.userId !== second.userId) {
    return { winner: null, tie: true };
  }
  if (first.checked && !first.trusted) {
    const rival = sorted.find((c) => c.trusted && c.userId !== first.userId
      && c.takenAtUtc.getTime() - first.takenAtUtc.getTime() <= TRUST_CLASH_MINUTES * 60_000);
    if (rival) return { winner: null, tie: false, clash: true };
  }
  return { winner: first, tie: false };
}

/** The AI/app always makes the call: a group is awarded to its earliest photo straight away. Admin and appeals can change it. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function identityStatusAfterAdd(_kind: IdentityKind, _memberCount: number, _aiUnsure: boolean): "awarded" | "pending" {
  return "awarded";
}

/** Two photos taken this close together, in place and time, are the same sighting: the first one wins. */
export const SAME_SPOT_METRES = 100;
export const SAME_SPOT_MINUTES = 15;

export type Spot = { lat: number | null; lng: number | null; takenAtUtc: Date | null };

const hasPlace = (s: Spot): s is { lat: number; lng: number; takenAtUtc: Date } =>
  s.lat != null && s.lng != null && Number.isFinite(s.lat) && Number.isFinite(s.lng) && s.takenAtUtc != null;

/** Great-circle distance in metres. */
export function distanceMetres(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** True when both photos have a location and time, and were taken within 100 m and 15 minutes of each other. */
export function sameSpot(a: Spot, b: Spot): boolean {
  if (!hasPlace(a) || !hasPlace(b)) return false;
  if (Math.abs(a.takenAtUtc.getTime() - b.takenAtUtc.getTime()) > SAME_SPOT_MINUTES * 60_000) return false;
  return distanceMetres(a.lat, a.lng, b.lat, b.lng) <= SAME_SPOT_METRES;
}
