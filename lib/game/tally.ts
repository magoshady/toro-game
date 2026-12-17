import type { Identity, Submission, User } from "@/lib/db/schema";

export type TallyRow = { userId: number; username: string; points: number; pending: number };

export function computeTally(users: Pick<User, "id" | "username">[], identities: Identity[], subs: Submission[]): TallyRow[] {
  const byId = new Map(subs.map((s) => [s.id, s]));
  const rows = new Map<number, TallyRow>(users.map((u) => [u.id, { userId: u.id, username: u.username, points: 0, pending: 0 }]));

  for (const i of identities) {
    if (i.status === "awarded" && i.winnerSubmissionId != null) {
      const winner = byId.get(i.winnerSubmissionId);
      const row = winner ? rows.get(winner.userId) : undefined;
      if (row) row.points += winner!.points ?? 1;
    }
  }
  const pendingIds = new Set(identities.filter((i) => i.status === "pending").map((i) => i.id));
  const counted = new Set<string>();
  for (const s of subs) {
    if (s.identityId == null || !pendingIds.has(s.identityId)) continue;
    const key = `${s.userId}:${s.identityId}`;
    if (counted.has(key)) continue;
    counted.add(key);
    const row = rows.get(s.userId);
    if (row) row.pending += 1;
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || a.username.localeCompare(b.username));
}
