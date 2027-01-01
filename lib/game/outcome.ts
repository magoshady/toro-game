export type Outcome = { label: "Points!" | "No point" | "Judging"; tone: "win" | "lose" | "wait"; points?: number; note?: string };

export function photoOutcome(
  sub: { id: number; status: "accepted" | "pending" | "rejected"; identityId: number | null; points?: number | null; flags?: string[] | null },
  identity: { status: "awarded" | "pending"; winnerSubmissionId: number | null } | null,
): Outcome {
  if (sub.status === "rejected") return { label: "No point", tone: "lose" };
  if (sub.status === "pending" && sub.flags?.includes("held_for_review")) return { label: "Judging", tone: "wait", note: "An admin is checking this one before it scores." };
  if (sub.status === "accepted" && identity?.status === "pending") return { label: "Judging", tone: "wait", note: "Photos of this were taken close together. The admin is checking who was first." };
  if (sub.status === "pending" || !identity || identity.status === "pending") return { label: "Judging", tone: "wait", note: "The judge couldn't finish this one yet — it will be re-run." };
  if (identity.winnerSubmissionId === sub.id) {
    if (sub.points === 0) return { label: "No point", tone: "lose", note: "The admin set this sighting to 0 points." };
    return { label: "Points!", tone: "win", points: sub.points ?? 1 };
  }
  return { label: "No point", tone: "lose", note: "Someone already scored this one with an earlier photo." };
}

/** "+3 POINTS", "+1 POINT", "NO POINT", "JUDGING". */
export function outcomeBadge(o: Outcome): string {
  if (o.label !== "Points!") return o.label.toUpperCase();
  const n = o.points ?? 1;
  return `+${n} ${n === 1 ? "POINT" : "POINTS"}`;
}
