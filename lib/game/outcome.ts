export type Outcome = { label: "Point!" | "No point" | "Waiting for admin"; tone: "win" | "lose" | "wait"; note?: string };

export function photoOutcome(
  sub: { id: number; status: "accepted" | "pending" | "rejected"; identityId: number | null },
  identity: { status: "awarded" | "pending"; winnerSubmissionId: number | null } | null,
): Outcome {
  if (sub.status === "rejected") return { label: "No point", tone: "lose" };
  if (sub.status === "pending" || !identity || identity.status === "pending") return { label: "Waiting for admin", tone: "wait" };
  if (identity.winnerSubmissionId === sub.id) return { label: "Point!", tone: "win" };
  return { label: "No point", tone: "lose", note: "This bull was already scored with an earlier photo." };
}
