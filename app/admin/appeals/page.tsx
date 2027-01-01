import { requireAdmin } from "@/lib/auth/session";
import { loadAppeals } from "@/lib/admin/appeals-query";
import { ActionForm } from "@/components/admin/ActionForm";
import { MemberCard } from "@/components/admin/MemberCard";
import { SightingFields } from "@/components/admin/SightingFields";
import { resolveAppealAction } from "../actions";

const field = "rounded-lg border border-black/15 px-2 h-11 sm:h-9 text-sm bg-white w-full";

export default async function AppealsPage() {
  await requireAdmin();
  const all = await loadAppeals();
  const open = all.filter((r) => r.a.status === "open");
  const done = all.filter((r) => r.a.status !== "open");
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-4xl leading-none">Appeals</h2>
        <p className="text-sm text-black/60 mt-1">Players asking you to overturn a &quot;No point&quot;. Uphold to award the point, or deny with a reply.</p>
      </div>
      {open.length === 0 && <p className="text-black/50">No open appeals.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        {open.map(({ a, s, who, group }) => {
          const ai = (s.aiResult ?? {}) as { identity?: string; kind?: string; points?: number };
          const lostContest = s.status === "accepted" && !!s.identityId;
          return (
            <MemberCard key={a.id} s={s} who={who}>
              <div className="rounded-lg bg-amber-100 p-2 mt-1">
                <strong className="text-xs">⚖️ {who} says:</strong>
                <p className="text-sm">{a.message}</p>
              </div>
              {lostContest && <p className="text-xs">Lost the points for “{group}” to an earlier photo. Upholding gives the points to this photo.</p>}
              <ActionForm action={resolveAppealAction} className="flex flex-col gap-2 mt-2">
                <input type="hidden" name="appealId" value={a.id} />
                {!lostContest && (
                  <>
                    <SightingFields label={ai.identity} kind={ai.kind} points={ai.points} />
                  </>
                )}
                <input name="reply" required placeholder="Reply to the player" className={field} />
                <div className="flex gap-2">
                  <button name="decision" value="upheld" className="flex-1 rounded-lg bg-alb-gold h-11 sm:h-9 font-semibold active:scale-95 transition">Uphold</button>
                  <button name="decision" value="denied" className="flex-1 rounded-lg bg-alb-red text-white h-11 sm:h-9 font-semibold active:scale-95 transition">Deny</button>
                </div>
              </ActionForm>
            </MemberCard>
          );
        })}
      </div>
      {done.length > 0 && (
        <details className="rounded-xl bg-white p-3 sm:p-4">
          <summary className="font-semibold cursor-pointer py-1">Decided appeals ({done.length})</summary>
          <ul className="mt-2 flex flex-col gap-2 text-sm break-words">
            {done.map(({ a, who }) => (
              <li key={a.id}>{a.status === "upheld" ? "✅" : "❌"} <strong>{who}</strong>: “{a.message}” → {a.response}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
