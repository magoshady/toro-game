import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth/session";
import { issueTicket, GameClosed } from "@/lib/game/clock";

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  try {
    return NextResponse.json({ ticket: await issueTicket(user.id, new Date()) });
  } catch (e) {
    if (e instanceof GameClosed) return NextResponse.json({ error: "Game closed" }, { status: 403 });
    throw e;
  }
}
