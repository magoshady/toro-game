import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getResultsRevealed } from "@/lib/game/settings";
import { loadTally } from "@/lib/game/tally-data";
import { ResultsSoon } from "@/components/ResultsSoon";

export default async function TallyPage() {
  const user = await requireUser();
  const revealed = await getResultsRevealed();
  if (user.role !== "admin" && !revealed) return <ResultsSoon />;

  const rows = await loadTally();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2 sm:gap-4">
        <h1 className="font-display text-5xl leading-none">TALLY</h1>
        {!revealed && <span className="text-xs bg-amber-300 rounded-full px-3 py-1">Only you (admin) can see this until results are revealed</span>}
      </div>
      {revealed && <Link href="/log" className="text-sm underline">See every admin decision</Link>}
      <ol className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <li key={r.userId}>
            <Link href={`/tally/${r.userId}`} className="flex items-center gap-3 sm:gap-4 rounded-xl bg-white p-3 sm:p-4 shadow-sm hover:ring-2 hover:ring-alb-gold active:scale-[0.99] transition">
              <span className={`shrink-0 font-display text-4xl w-10 sm:w-12 text-center ${i === 0 ? "text-alb-gold" : "text-black/40"}`}>{i + 1}</span>
              <span className="flex-1 min-w-0 truncate font-semibold text-lg">{r.username}</span>
              {r.pending > 0 && <span className="shrink-0 text-xs text-black/50">{r.pending} pending</span>}
              <span className="shrink-0 font-display text-4xl sm:text-5xl tabular-nums">{r.points}<span className="text-base text-black/40 ml-1">pts</span></span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
