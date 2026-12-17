import { describe, it, expect } from "vitest";
import { computeTally } from "@/lib/game/tally";
import type { Identity, Submission, User } from "@/lib/db/schema";

const user = (id: number, username: string) => ({ id, username, role: "player" }) as User;
const ident = (id: number, status: "awarded" | "pending", winnerSubmissionId: number | null) =>
  ({ id, kind: "thing", label: `L${id}`, status, winnerSubmissionId }) as Identity;
const sub = (id: number, userId: number, identityId: number | null, status: Submission["status"] = "accepted", points: number | null = 1) =>
  ({ id, userId, identityId, status, points }) as Submission;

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

  it("adds up each winning sighting's points (4 + 2 = 6)", () => {
    const users = [user(1, "ana"), user(2, "rodri")];
    const identities = [ident(100, "awarded", 1), ident(101, "awarded", 2), ident(102, "awarded", 3)];
    const subs = [sub(1, 1, 100, "accepted", 4), sub(2, 1, 101, "accepted", 2), sub(3, 2, 102, "accepted", 5), sub(4, 2, 100, "accepted", 5)];
    expect(computeTally(users, identities, subs).map((r) => [r.username, r.points])).toEqual([["ana", 6], ["rodri", 5]]);
  });

  it("orders ties by username", () => {
    expect(computeTally([user(2, "zed"), user(1, "abe")], [], []).map((r) => r.username)).toEqual(["abe", "zed"]);
  });
});
