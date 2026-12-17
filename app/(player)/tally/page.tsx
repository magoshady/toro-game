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
      <div className="flex items-end justify-between gap-4">
        <h1 className="font-display text-5xl leading-none">TALLY</h1>
        {!revealed && <span className="text-xs bg-amber-300 rounded-full px-3 py-1">Only you (admin) can see this until results are revealed</span>}
      </div>
      {revealed && <Link href="/log" className="text-sm underline">See every admin decision</Link>}
      <ol className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <li key={r.userId}>
            <Link href={`/tally/${r.userId}`} className="flex items-center gap-4 rounded-xl bg-white p-4 shadow-sm hover:ring-2 hover:ring-alb-gold">
              <span className={`font-display text-4xl w-12 text-center ${i === 0 ? "text-alb-gold" : "text-black/40"}`}>{i + 1}</span>
              <span className="flex-1 font-semibold text-lg">{r.username}</span>
              {r.pending > 0 && <span className="text-xs text-black/50">{r.pending} pending</span>}
              <span className="font-display text-5xl tabular-nums">{r.points}<span className="text-base text-black/40 ml-1">pts</span></span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
