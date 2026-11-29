import { describe, it, expect } from "vitest";
import { computeTally } from "@/lib/game/tally";
import type { Identity, Submission, User } from "@/lib/db/schema";

const user = (id: number, username: string) => ({ id, username, role: "player" }) as User;
const ident = (id: number, status: "awarded" | "pending", winnerSubmissionId: number | null) =>
  ({ id, kind: "logo", label: `L${id}`, status, winnerSubmissionId }) as Identity;
const sub = (id: number, userId: number, identityId: number | null, status: Submission["status"] = "accepted") =>
  ({ id, userId, identityId, status }) as Submission;

describe("computeTally", () => {
  it("counts awarded identities for the winner and pending ones as pending", () => {
    const users = [user(1, "ana"), user(2, "rodri")];
    const identities = [ident(100, "awarded", 1), ident(101, "awarded", 2), ident(102, "awarded", 3), ident(103, "pending", null)];
    const subs = [sub(1, 1, 100), sub(2, 2, 101), sub(3, 2, 102), sub(4, 1, 103), sub(5, 2, 103), sub(6, 1, 100, "accepted")];
    expect(computeTally(users, identities, subs)).toEqual([
      { userId: 2, username: "rodri", points: 2, pending: 1 },
      { userId: 1, username: "ana", points: 1, pending: 1 },
    ]);
  });

  it("orders ties by username", () => {
    expect(computeTally([user(2, "zed"), user(1, "abe")], [], []).map((r) => r.username)).toEqual(["abe", "zed"]);
  });
});
