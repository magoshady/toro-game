import { describe, it, expect } from "vitest";
import { photoOutcome, outcomeBadge } from "@/lib/game/outcome";

const sub = (id: number, status: "accepted" | "pending" | "rejected", identityId: number | null = null, points: number | null = null) => ({ id, status, identityId, points });

describe("photoOutcome", () => {
  it("rejected → no point", () => expect(photoOutcome(sub(1, "rejected"), null).label).toBe("No point"));
  it("pending without identity → still judging", () => expect(photoOutcome(sub(1, "pending"), null).label).toBe("Judging"));
  it("winner of an awarded group → its points", () =>
    expect(photoOutcome(sub(1, "accepted", 9, 4), { status: "awarded", winnerSubmissionId: 1 })).toMatchObject({ label: "Points!", points: 4 }));
  it("winner the admin set to 0 → no point, explained", () =>
    expect(photoOutcome(sub(1, "accepted", 9, 0), { status: "awarded", winnerSubmissionId: 1 })).toMatchObject({ label: "No point", note: "The admin set this sighting to 0 points." }));
  it("unsettled group → still judging", () =>
    expect(photoOutcome(sub(1, "accepted", 9), { status: "pending", winnerSubmissionId: 1 }).label).toBe("Judging"));
  it("someone else won it → no point, explained", () => {
    const o = photoOutcome(sub(1, "accepted", 9, 3), { status: "awarded", winnerSubmissionId: 2 });
    expect(o).toMatchObject({ label: "No point", note: "Someone already scored this one with an earlier photo." });
  });
});

describe("outcomeBadge", () => {
  it("shows the points", () => {
    expect(outcomeBadge({ label: "Points!", tone: "win", points: 5 })).toBe("+5 POINTS");
    expect(outcomeBadge({ label: "Points!", tone: "win", points: 1 })).toBe("+1 POINT");
    expect(outcomeBadge({ label: "No point", tone: "lose" })).toBe("NO POINT");
  });
});
