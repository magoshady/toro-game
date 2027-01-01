import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { photoOutcome } from "@/lib/game/outcome";
import { VerdictCard } from "@/components/VerdictCard";

export default async function MyPhotosPage() {
  const user = await requireUser();
  const rows = await getDb()
    .select({ s: schema.submissions, i: schema.identities, a: schema.appeals })
    .from(schema.submissions)
    .leftJoin(schema.identities, eq(schema.submissions.identityId, schema.identities.id))
    .leftJoin(schema.appeals, eq(schema.appeals.submissionId, schema.submissions.id))
    .where(eq(schema.submissions.userId, user.id))
    .orderBy(desc(schema.submissions.createdAt));

  return (
    <div className="w-full min-w-0 flex flex-col gap-4">
      <h1 className="font-display text-5xl leading-none">MY SIGHTINGS</h1>
      {rows.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-black/60 flex flex-col items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="w-28" />
          No sightings yet. Go find some albiceleste!
        </div>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] sm:grid-cols-2 md:grid-cols-3 gap-4">
          {rows.map(({ s, i, a }) => (
            <VerdictCard key={s.id} id={s.id} outcome={photoOutcome(s, i)} reason={s.reason} takenAtUtc={s.takenAtUtc}
              label={i?.label} device={s.make ? `${s.make} ${s.model}` : null} appeal={a} canAppeal media={s.media} durationS={s.durationS} />
          ))}
        </ul>
      )}
    </div>
  );
}
