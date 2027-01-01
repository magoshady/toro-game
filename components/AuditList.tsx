import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { formatSydney } from "@/lib/time";

const labels: Record<string, string> = {
  confirm_winner: "Awarded a contested sighting", merge_identities: "Merged two groups", split_submission: "Split a photo into its own group",
  rename_identity: "Renamed a sighting", set_points: "Changed the points", override_verdict: "Overrode the AI verdict", reveal_results: "Revealed the results",
  hide_results: "Hid the results", create_player: "Added a player", reset_password: "Reset a password",
};

export async function AuditList() {
  const rows = await getDb()
    .select({ a: schema.auditLog, who: schema.users.username })
    .from(schema.auditLog)
    .innerJoin(schema.users, eq(schema.auditLog.actorId, schema.users.id))
    .orderBy(desc(schema.auditLog.createdAt));
  if (!rows.length) return <p className="text-black/50">No decisions yet.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map(({ a, who }) => (
        <li key={a.id} className="min-w-0 rounded-xl bg-white p-3 text-sm shadow-sm break-words">
          <div className="flex flex-wrap justify-between gap-x-2">
            <strong>{labels[a.action] ?? a.action}</strong>
            <span className="text-black/50 text-xs sm:text-sm">{formatSydney(a.createdAt)} · {who}</span>
          </div>
          <div className="text-black/60">{a.target}</div>
          {a.note && <div className="italic">“{a.note}”</div>}
          <details className="text-xs text-black/50">
            <summary className="py-1.5 cursor-pointer">details</summary>
            <pre className="whitespace-pre-wrap break-all">{JSON.stringify({ before: a.before, after: a.after }, null, 1)}</pre>
          </details>
        </li>
      ))}
    </ul>
  );
}
