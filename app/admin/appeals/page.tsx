import { requireAdmin } from "@/lib/auth/session";
import { loadAppeals } from "@/lib/admin/appeals-query";
import { ActionForm } from "@/components/admin/ActionForm";
import { MemberCard } from "@/components/admin/MemberCard";
import { resolveAppealAction } from "../actions";

const field = "rounded-lg border border-black/15 px-2 py-1.5 text-sm bg-white w-full";

export default async function AppealsPage() {
  await requireAdmin();
  const all = await loadAppeals();
  const open = all.filter((r) => r.a.status === "open");
  const done = all.filter((r) => r.a.status !== "open");
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-4xl">Appeals</h2>
        <p className="text-sm text-black/60">Players asking you to overturn a &quot;No point&quot;. Uphold to award the point, or deny with a reply.</p>
      </div>
      {open.length === 0 && <p className="text-black/50">No open appeals.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {open.map(({ a, s, who, group }) => {
          const ai = (s.aiResult ?? {}) as { identity?: string; kind?: string };
          const lostContest = s.status === "accepted" && !!s.identityId;
          return (
            <MemberCard key={a.id} s={s} who={who}>
              <div className="rounded-lg bg-amber-100 p-2 mt-1">
                <strong className="text-xs">⚖️ {who} says:</strong>
                <p className="text-sm">{a.message}</p>
              </div>
              {lostContest && <p className="text-xs">Lost the point for “{group}” to an earlier photo. Upholding gives the point to this photo.</p>}
              <ActionForm action={resolveAppealAction} className="flex flex-col gap-2 mt-2">
                <input type="hidden" name="appealId" value={a.id} />
                {!lostContest && (
                  <>
                    <input name="label" defaultValue={ai.identity ?? ""} placeholder="Which bull? e.g. R.M. Williams logo" className={field} />
                    <select name="kind" defaultValue={ai.kind && ai.kind !== "none" ? ai.kind : "logo"} className={field}>
                      <option value="live_bull">Live bull (each photo scores)</option>
                      <option value="logo">Logo / brand</option>
                      <option value="word">Word</option>
                      <option value="artwork">Artwork</option>
                      <option value="object">Object</option>
                    </select>
                  </>
                )}
                <input name="reply" required placeholder="Reply to the player" className={field} />
                <div className="flex gap-2">
                  <button name="decision" value="upheld" className="flex-1 rounded-lg bg-toro-neon py-1.5 font-semibold">Uphold</button>
                  <button name="decision" value="denied" className="flex-1 rounded-lg bg-toro-rec text-white py-1.5 font-semibold">Deny</button>
                </div>
              </ActionForm>
            </MemberCard>
          );
        })}
      </div>
      {done.length > 0 && (
        <details className="rounded-xl bg-white p-4">
          <summary className="font-semibold cursor-pointer">Decided appeals ({done.length})</summary>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {done.map(({ a, who }) => (
              <li key={a.id}>{a.status === "upheld" ? "✅" : "❌"} <strong>{who}</strong>: “{a.message}” → {a.response}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
