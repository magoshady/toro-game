import { describe, it, expect } from "vitest";
import { photoOutcome } from "@/lib/game/outcome";

const sub = (id: number, status: "accepted" | "pending" | "rejected", identityId: number | null = null) => ({ id, status, identityId });

describe("photoOutcome", () => {
  it("rejected → no point", () => expect(photoOutcome(sub(1, "rejected"), null).label).toBe("No point"));
  it("pending without identity → still judging", () => expect(photoOutcome(sub(1, "pending"), null).label).toBe("Judging"));
  it("winner of an awarded identity → point", () =>
    expect(photoOutcome(sub(1, "accepted", 9), { status: "awarded", winnerSubmissionId: 1 }).label).toBe("Point!"));
  it("unsettled identity → still judging", () =>
    expect(photoOutcome(sub(1, "accepted", 9), { status: "pending", winnerSubmissionId: 1 }).label).toBe("Judging"));
  it("someone else won it → no point, explained", () => {
    const o = photoOutcome(sub(1, "accepted", 9), { status: "awarded", winnerSubmissionId: 2 });
    expect(o).toMatchObject({ label: "No point", note: "This bull was already scored with an earlier photo." });
  });
});
