import { describe, it, expect, beforeAll } from "vitest";
import { isGameOpen, opensAt, closesAt, gamePhase, issueTicket, verifyTicket, GameClosed, GameNotOpen } from "@/lib/game/clock";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
  delete process.env.GAME_OPENS_AT;
  delete process.env.GAME_CLOSES_AT;
});

const at = (iso: string) => new Date(iso);

describe("game clock", () => {
  it("opens at midnight Sydney on 1 Jan 2027 (Review Focus 2)", () => {
    expect(opensAt().toISOString()).toBe("2026-12-31T13:00:00.000Z");
    expect(gamePhase(at("2026-12-31T12:59:59Z"))).toBe("before");
    expect(isGameOpen(at("2026-12-31T13:00:00Z"))).toBe(true);
  });

  it("closes at 08:00 Sydney on Sat 11 Dec 2027", () => {
    expect(closesAt().toISOString()).toBe("2027-12-10T21:00:00.000Z");
    expect(isGameOpen(at("2027-12-10T20:59:59Z"))).toBe(true);
    expect(gamePhase(at("2027-12-10T21:00:00Z"))).toBe("closed");
  });

  it("refuses an upload ticket before the open, saying it's not open yet", async () => {
    const p = issueTicket(7, at("2026-12-20T00:00:00Z"));
    await expect(p).rejects.toThrow(GameNotOpen);
    await expect(issueTicket(7, at("2026-12-20T00:00:00Z"))).rejects.toThrow("Game not open yet");
  });

  it("refuses to issue an upload ticket after the close", async () => {
    await expect(issueTicket(7, at("2027-12-10T21:00:01Z"))).rejects.toThrow(GameClosed);
  });

  it("accepts a ticket issued 1 minute before close and used 5 minutes after", async () => {
    const ticket = await issueTicket(7, at("2027-12-10T20:59:00Z"));
    await expect(verifyTicket(ticket, 7, at("2027-12-10T21:05:00Z"))).resolves.toBe(true);
  });

  it("rejects a ticket for another player", async () => {
    const ticket = await issueTicket(7, at("2027-06-01T00:00:00Z"));
    await expect(verifyTicket(ticket, 8, at("2027-06-01T00:01:00Z"))).resolves.toBe(false);
  });

  it("rejects a forged or stale ticket", async () => {
    await expect(verifyTicket("garbage", 7, at("2027-06-01T00:00:00Z"))).resolves.toBe(false);
    const ticket = await issueTicket(7, at("2027-06-01T00:00:00Z"));
    await expect(verifyTicket(ticket, 7, at("2027-06-01T02:00:00Z"))).resolves.toBe(false);
  });
});
