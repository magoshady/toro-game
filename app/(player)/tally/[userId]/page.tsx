import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { getResultsRevealed } from "@/lib/game/settings";
import { ResultsSoon } from "@/components/ResultsSoon";
import { VerdictCard } from "@/components/VerdictCard";

export default async function PlayerPointsPage({ params }: { params: Promise<{ userId: string }> }) {
  const user = await requireUser();
  if (user.role !== "admin" && !(await getResultsRevealed())) return <ResultsSoon />;
  const userId = Number((await params).userId);
  const db = getDb();
  const [player] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!player) notFound();
  const rows = await db
    .select({ s: schema.submissions, i: schema.identities })
    .from(schema.identities)
    .innerJoin(schema.submissions, eq(schema.identities.winnerSubmissionId, schema.submissions.id))
    .where(and(eq(schema.identities.status, "awarded"), eq(schema.submissions.userId, userId)));
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-5xl leading-none">{player.username.toUpperCase()} · {rows.length} TOROS</h1>
      <ul className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {rows.map(({ s, i }) => (
          <VerdictCard key={s.id} id={s.id} outcome={{ label: "Point!", tone: "win" }} reason={s.reason}
            takenAtUtc={s.takenAtUtc} label={i.label} device={s.make ? `${s.make} ${s.model}` : null} media={s.media} durationS={s.durationS} />
        ))}
      </ul>
    </div>
  );
}
