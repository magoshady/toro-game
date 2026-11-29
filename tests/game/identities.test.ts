import { describe, it, expect } from "vitest";
import { suggestWinner, identityStatusAfterAdd } from "@/lib/game/identities";

const c = (submissionId: number, userId: number, iso: string) => ({ submissionId, userId, takenAtUtc: new Date(iso) });

describe("suggestWinner", () => {
  it("picks the earliest photo by UTC even if it was uploaded last", () => {
    const cands = [c(1, 10, "2026-05-02T00:00:00Z"), c(2, 11, "2026-05-03T00:00:00Z"), c(3, 12, "2026-05-01T23:59:59Z")];
    expect(suggestWinner(cands)).toEqual({ winner: cands[2], tie: false });
  });
  it("reports an exact tie for the admin to settle", () => {
    expect(suggestWinner([c(1, 10, "2026-05-02T00:00:00Z"), c(2, 11, "2026-05-02T00:00:00Z")])).toEqual({ winner: null, tie: true });
  });
  it("handles no candidates", () => {
    expect(suggestWinner([])).toEqual({ winner: null, tie: false });
  });
});

describe("identityStatusAfterAdd", () => {
  it("awards a brand-new identity", () => expect(identityStatusAfterAdd("logo", 1, false)).toBe("awarded"));
  it("awards a shared identity straight away (earliest photo wins)", () => expect(identityStatusAfterAdd("logo", 2, false)).toBe("awarded"));
  it("awards even when the AI was unsure", () => expect(identityStatusAfterAdd("word", 1, true)).toBe("awarded"));
  it("awards a live bull on its own", () => expect(identityStatusAfterAdd("live_bull", 1, false)).toBe("awarded"));
  it("awards an unsure live bull", () => expect(identityStatusAfterAdd("live_bull", 1, true)).toBe("awarded"));
});

describe("suggestWinner same-player tie (review #3)", () => {
  it("picks the lower submission id when one player's two photos share a timestamp", () => {
    const cands = [c(7, 10, "2026-05-02T00:00:00Z"), c(5, 10, "2026-05-02T00:00:00Z")];
    expect(suggestWinner(cands)).toEqual({ winner: cands[1], tie: false });
  });
});
