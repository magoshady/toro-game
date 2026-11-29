import { describe, it, expect, beforeAll } from "vitest";
import { isGameOpen, closesAt, issueTicket, verifyTicket, GameClosed } from "@/lib/game/clock";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-123";
  process.env.GAME_CLOSES_AT = "2026-12-11T21:00:00Z";
});

const at = (iso: string) => new Date(iso);

describe("game clock (Review Focus 3)", () => {
  it("closes at 08:00 Sydney on Sat 12 Dec 2026", () => {
    expect(closesAt().toISOString()).toBe("2026-12-11T21:00:00.000Z");
    expect(isGameOpen(at("2026-12-11T20:59:59Z"))).toBe(true);
    expect(isGameOpen(at("2026-12-11T21:00:00Z"))).toBe(false);
  });

  it("refuses to issue an upload ticket after the close", async () => {
    await expect(issueTicket(7, at("2026-12-11T21:00:01Z"))).rejects.toThrow(GameClosed);
  });

  it("accepts a ticket issued 1 minute before close and used 5 minutes after", async () => {
    const ticket = await issueTicket(7, at("2026-12-11T20:59:00Z"));
    await expect(verifyTicket(ticket, 7, at("2026-12-11T21:05:00Z"))).resolves.toBe(true);
  });

  it("rejects a ticket for another player", async () => {
    const ticket = await issueTicket(7, at("2026-12-01T00:00:00Z"));
    await expect(verifyTicket(ticket, 8, at("2026-12-01T00:01:00Z"))).resolves.toBe(false);
  });

  it("rejects a forged or stale ticket", async () => {
    await expect(verifyTicket("garbage", 7, at("2026-12-01T00:00:00Z"))).resolves.toBe(false);
    const ticket = await issueTicket(7, at("2026-12-01T00:00:00Z"));
    await expect(verifyTicket(ticket, 7, at("2026-12-01T02:00:00Z"))).resolves.toBe(false);
  });
});
