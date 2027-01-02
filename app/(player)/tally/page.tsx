import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getResultsRevealed } from "@/lib/game/settings";
import { loadTally } from "@/lib/game/tally-data";
import type { TallyRow } from "@/lib/game/tally";

export default async function TallyPage() {
  const user = await requireUser();
  const revealed = await getResultsRevealed();
  // Everyone sees the standings. Each player's photos and the decision log stay closed until the reveal.
  const canOpen = revealed || user.role === "admin";

  const rows = await loadTally();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2 sm:gap-4">
        <h1 className="font-display text-5xl leading-none">TALLY</h1>
        {!revealed && user.role === "admin" && <span className="text-xs bg-amber-300 rounded-full px-3 py-1">Players see these standings. Photos and the log open at the reveal</span>}
      </div>
      {revealed ? <Link href="/log" className="text-sm underline">See every admin decision</Link>
        : user.role !== "admin" && <p className="text-sm text-black/60">Everyone&apos;s photos open at the big reveal.</p>}
      <ol className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <li key={r.userId}>
            {canOpen ? (
              <Link href={`/tally/${r.userId}`} className={`${ROW} hover:ring-2 hover:ring-alb-gold active:scale-[0.99] transition`}>
                <TallyRowBody r={r} place={i + 1} me={r.userId === user.id} />
              </Link>
            ) : (
              <div className={`${ROW} ${r.userId === user.id ? "ring-2 ring-alb-celeste" : ""}`}>
                <TallyRowBody r={r} place={i + 1} me={r.userId === user.id} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

const ROW = "flex items-center gap-3 sm:gap-4 rounded-xl bg-white p-3 sm:p-4 shadow-sm";

function TallyRowBody({ r, place, me }: { r: TallyRow; place: number; me: boolean }) {
  return (
    <>
      <span className={`shrink-0 font-display text-4xl w-10 sm:w-12 text-center ${place === 1 ? "text-alb-gold" : "text-black/40"}`}>{place}</span>
      <span className="flex-1 min-w-0 truncate font-semibold text-lg">{r.username}{me && <span className="ml-2 text-xs font-normal text-black/50">you</span>}</span>
      {r.pending > 0 && <span className="shrink-0 text-xs text-black/50">{r.pending} pending</span>}
      <span className="shrink-0 font-display text-4xl sm:text-5xl tabular-nums">{r.points}<span className="text-base text-black/40 ml-1">pts</span></span>
    </>
  );
}
