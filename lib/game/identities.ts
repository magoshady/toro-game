import type { IdentityKind } from "@/lib/db/schema";

export type Candidate = { submissionId: number; userId: number; takenAtUtc: Date };

/** Earliest photo by UTC wins; an exact tie between different players is left to the admin. */
export function suggestWinner(cands: Candidate[]): { winner: Candidate | null; tie: boolean } {
  if (cands.length === 0) return { winner: null, tie: false };
  const sorted = [...cands].sort((a, b) => a.takenAtUtc.getTime() - b.takenAtUtc.getTime() || a.submissionId - b.submissionId);
  const [first, second] = sorted;
  if (second && first.takenAtUtc.getTime() === second.takenAtUtc.getTime() && first.userId !== second.userId) {
    return { winner: null, tie: true };
  }
  return { winner: first, tie: false };
}

/** The AI/app always makes the call: a group is awarded to its earliest photo straight away. Admin and appeals can change it. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function identityStatusAfterAdd(_kind: IdentityKind, _memberCount: number, _aiUnsure: boolean): "awarded" | "pending" {
  return "awarded";
}
