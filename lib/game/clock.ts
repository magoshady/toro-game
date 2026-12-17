import { sealData, unsealData } from "iron-session";
import { sessionPassword } from "@/lib/auth/secret";

export class GameClosed extends Error {
  constructor(message = "Game closed") {
    super(message);
  }
}

/** Uploads haven't opened yet (still before midnight Sydney, 1 Jan). */
export class GameNotOpen extends GameClosed {
  constructor() {
    super("Game not open yet");
  }
}

export { GAME_YEAR } from "./year";

const DEFAULT_OPEN = "2026-12-31T13:00:00Z"; // 00:00 Sydney (AEDT), Fri 1 Jan 2027
const DEFAULT_CLOSE = "2027-12-10T21:00:00Z"; // 08:00 Sydney (AEDT), Sat 11 Dec 2027
const TICKET_MAX_AGE_MS = 60 * 60 * 1000;

export const opensAt = () => new Date(process.env.GAME_OPENS_AT || DEFAULT_OPEN);
export const closesAt = () => new Date(process.env.GAME_CLOSES_AT || DEFAULT_CLOSE);

export function gamePhase(now: Date): "before" | "open" | "closed" {
  if (now.getTime() < opensAt().getTime()) return "before";
  return now.getTime() < closesAt().getTime() ? "open" : "closed";
}
export const isGameOpen = (now: Date) => gamePhase(now) === "open";

type Ticket = { userId: number; issuedAt: number };

/** Signed proof that an upload started while the game was open. */
export async function issueTicket(userId: number, now: Date): Promise<string> {
  const phase = gamePhase(now);
  if (phase === "before") throw new GameNotOpen();
  if (phase === "closed") throw new GameClosed();
  return sealData({ userId, issuedAt: now.getTime() } satisfies Ticket, { password: sessionPassword(), ttl: 0 });
}

export async function verifyTicket(ticket: string, userId: number, now: Date): Promise<boolean> {
  try {
    const t = await unsealData<Partial<Ticket>>(ticket, { password: sessionPassword(), ttl: 0 });
    return (
      t.userId === userId &&
      typeof t.issuedAt === "number" &&
      t.issuedAt >= opensAt().getTime() &&
      t.issuedAt < closesAt().getTime() &&
      now.getTime() - t.issuedAt <= TICKET_MAX_AGE_MS
    );
  } catch {
    return false;
  }
}
