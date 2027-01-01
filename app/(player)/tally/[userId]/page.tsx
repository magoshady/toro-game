import { and, asc, desc, eq } from "drizzle-orm";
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
    .where(and(eq(schema.identities.status, "awarded"), eq(schema.submissions.userId, userId)))
    .orderBy(desc(schema.submissions.points), asc(schema.submissions.takenAtUtc));
  const total = rows.reduce((n, { s }) => n + (s.points ?? 1), 0);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-4xl sm:text-5xl leading-none break-words">
        {player.username.toUpperCase()} · {total} {total === 1 ? "POINT" : "POINTS"}
      </h1>
      <p className="text-sm text-black/60">{rows.length} {rows.length === 1 ? "sighting" : "sightings"}, most random first.</p>
      <ul className="grid grid-cols-[minmax(0,1fr)] sm:grid-cols-2 md:grid-cols-3 gap-4">
        {rows.map(({ s, i }) => (
          <VerdictCard key={s.id} id={s.id} outcome={s.points === 0 ? { label: "No point", tone: "lose", note: "The admin set this sighting to 0 points." } : { label: "Points!", tone: "win", points: s.points ?? 1 }} reason={s.reason}
            takenAtUtc={s.takenAtUtc} label={i.label} device={s.make ? `${s.make} ${s.model}` : null} media={s.media} durationS={s.durationS} />
        ))}
      </ul>
    </div>
  );
}
