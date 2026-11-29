import type { IdentityKind } from "@/lib/db/schema";

export type Candidate = { submissionId: number; userId: number; takenAtUtc: Date };

/** Earliest photo by UTC wins; an exact tie is left to the admin. */
export function suggestWinner(cands: Candidate[]): { winner: Candidate | null; tie: boolean } {
  if (cands.length === 0) return { winner: null, tie: false };
  const sorted = [...cands].sort((a, b) => a.takenAtUtc.getTime() - b.takenAtUtc.getTime());
  if (sorted.length > 1 && sorted[0].takenAtUtc.getTime() === sorted[1].takenAtUtc.getTime()) {
    return { winner: null, tie: true };
  }
  return { winner: sorted[0], tie: false };
}

export function identityStatusAfterAdd(kind: IdentityKind, memberCount: number, aiAmbiguous: boolean): "awarded" | "pending" {
  if (aiAmbiguous) return "pending";
  if (kind === "live_bull") return "awarded";
  return memberCount === 1 ? "awarded" : "pending";
}
