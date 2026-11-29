import { sealData, unsealData } from "iron-session";
import { sessionPassword } from "@/lib/auth/secret";

export class GameClosed extends Error {
  constructor() {
    super("Game closed");
  }
}

const DEFAULT_CLOSE = "2026-12-11T21:00:00Z"; // 08:00 Sydney (AEDT), Sat 12 Dec 2026
const TICKET_MAX_AGE_MS = 60 * 60 * 1000;

export const closesAt = () => new Date(process.env.GAME_CLOSES_AT || DEFAULT_CLOSE);
export const isGameOpen = (now: Date) => now.getTime() < closesAt().getTime();

type Ticket = { userId: number; issuedAt: number };

/** Signed proof that an upload started while the game was open. */
export async function issueTicket(userId: number, now: Date): Promise<string> {
  if (!isGameOpen(now)) throw new GameClosed();
  return sealData({ userId, issuedAt: now.getTime() } satisfies Ticket, { password: sessionPassword(), ttl: 0 });
}

export async function verifyTicket(ticket: string, userId: number, now: Date): Promise<boolean> {
  try {
    const t = await unsealData<Partial<Ticket>>(ticket, { password: sessionPassword(), ttl: 0 });
    return (
      t.userId === userId &&
      typeof t.issuedAt === "number" &&
      t.issuedAt < closesAt().getTime() &&
      now.getTime() - t.issuedAt <= TICKET_MAX_AGE_MS
    );
  } catch {
    return false;
  }
}
