import { requireAdmin } from "@/lib/auth/session";
import { loadReviewQueue, loadRejected, loadGroups } from "@/lib/admin/queries";
import { RejudgeButton } from "@/components/admin/RejudgeButton";

// Re-judging runs the AI on several photos/videos in one go.
export const maxDuration = 300;
import { ActionForm } from "@/components/admin/ActionForm";
import { MemberCard } from "@/components/admin/MemberCard";
import { SightingFields } from "@/components/admin/SightingFields";
import { overrideAction } from "../actions";

const field = "rounded-lg border border-black/15 px-2 h-11 sm:h-9 text-sm bg-white w-full";

export default async function ReviewPage() {
  await requireAdmin();
  const [queue, rejected, groups] = await Promise.all([loadReviewQueue(), loadRejected(), loadGroups()]);
  const held = (s: { flags: string[] }) => s.flags.includes("held_for_review");
  const waiting = queue.filter(({ s }) => s.status === "pending" && !held(s)).length + groups.contested.filter((g) => g.identity.status === "pending").length;
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-4xl leading-none">Review queue</h2>
        <p className="text-sm text-black/60 mt-1">Camera-roll photos the judge accepted but that show signs of edited data (held until you accept them), photos the judge couldn&apos;t finish (re-judge them below), plus scored photos flagged for a look (unknown camera, new phone, a thing name the AI made up).</p>
      </div>
      <RejudgeButton waiting={waiting} />
      {queue.length === 0 && <p className="text-black/50">All clear.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        {queue.map(({ s, who }) => {
          const ai = (s.aiResult ?? {}) as { identity?: string; kind?: string; points?: number };
          return (
            <MemberCard key={s.id} s={s} who={who}>
              <span className="text-xs font-semibold">{s.status === "pending" ? (held(s) ? "Held: check before it scores" : "Waiting for your call") : "Accepted, but flagged"}</span>
              <ActionForm action={overrideAction} className="flex flex-col gap-2 mt-2">
                <input type="hidden" name="submissionId" value={s.id} />
                <SightingFields label={ai.identity} kind={ai.kind} points={s.points ?? ai.points} />
                <input name="reason" required placeholder="Reason shown to the player" className={field} />
                <div className="flex gap-2">
                  <button name="decision" value="accepted" className="flex-1 rounded-lg bg-alb-gold h-11 sm:h-9 font-semibold active:scale-95 transition">Accept</button>
                  <button name="decision" value="rejected" className="flex-1 rounded-lg bg-alb-red text-white h-11 sm:h-9 font-semibold active:scale-95 transition">Reject</button>
                </div>
              </ActionForm>
            </MemberCard>
          );
        })}
      </div>
      <details className="rounded-xl bg-white p-3 sm:p-4">
        <summary className="font-semibold cursor-pointer py-1">Rejected photos ({rejected.length}) — overturn a wrong call</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 mt-3">
          {rejected.map(({ s, who }) => (
            <MemberCard key={s.id} s={s} who={who}>
              <ActionForm action={overrideAction} className="flex flex-col gap-2 mt-2">
                <input type="hidden" name="submissionId" value={s.id} />
                <input type="hidden" name="decision" value="accepted" />
                <SightingFields label={(s.aiResult as { identity?: string } | null)?.identity} kind="person" required />
                <input name="reason" required placeholder="Reason shown to the player" className={field} />
                <button className="rounded-lg bg-alb-gold h-11 sm:h-9 font-semibold active:scale-95 transition">Accept after all</button>
              </ActionForm>
            </MemberCard>
          ))}
        </div>
      </details>
    </section>
  );
}
