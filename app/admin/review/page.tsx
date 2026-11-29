import { requireAdmin } from "@/lib/auth/session";
import { loadReviewQueue, loadRejected, loadGroups } from "@/lib/admin/queries";
import { RejudgeButton } from "@/components/admin/RejudgeButton";

// Re-judging runs the AI on several photos/videos in one go.
export const maxDuration = 300;
import { ActionForm } from "@/components/admin/ActionForm";
import { MemberCard } from "@/components/admin/MemberCard";
import { overrideAction } from "../actions";

const field = "rounded-lg border border-black/15 px-2 py-1.5 text-sm bg-white w-full";

export default async function ReviewPage() {
  await requireAdmin();
  const [queue, rejected, groups] = await Promise.all([loadReviewQueue(), loadRejected(), loadGroups()]);
  const waiting = queue.filter(({ s }) => s.status === "pending").length + groups.contested.filter((g) => g.identity.status === "pending").length;
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-4xl">Review queue</h2>
        <p className="text-sm text-black/60">Photos the judge couldn&apos;t finish (re-judge them below), plus scored photos flagged for a look (unknown camera, new phone, new bull name).</p>
      </div>
      <RejudgeButton waiting={waiting} />
      {queue.length === 0 && <p className="text-black/50">All clear.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {queue.map(({ s, who }) => {
          const ai = (s.aiResult ?? {}) as { identity?: string; kind?: string };
          return (
            <MemberCard key={s.id} s={s} who={who}>
              <span className="text-xs font-semibold">{s.status === "pending" ? "Waiting for your call" : "Accepted, but flagged"}</span>
              <ActionForm action={overrideAction} className="flex flex-col gap-2 mt-2">
                <input type="hidden" name="submissionId" value={s.id} />
                <input name="label" defaultValue={ai.identity ?? ""} placeholder="Which bull? e.g. Osborne bull" className={field} />
                <select name="kind" defaultValue={ai.kind && ai.kind !== "none" ? ai.kind : "object"} className={field}>
                  <option value="live_bull">Live bull (each photo scores)</option>
                  <option value="logo">Logo / brand</option>
                  <option value="word">Word</option>
                  <option value="artwork">Artwork</option>
                  <option value="object">Object</option>
                </select>
                <input name="reason" required placeholder="Reason shown to the player" className={field} />
                <div className="flex gap-2">
                  <button name="decision" value="accepted" className="flex-1 rounded-lg bg-toro-neon py-1.5 font-semibold">Accept</button>
                  <button name="decision" value="rejected" className="flex-1 rounded-lg bg-toro-rec text-white py-1.5 font-semibold">Reject</button>
                </div>
              </ActionForm>
            </MemberCard>
          );
        })}
      </div>
      <details className="rounded-xl bg-white p-4">
        <summary className="font-semibold cursor-pointer">Rejected photos ({rejected.length}) — overturn a wrong call</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-3">
          {rejected.map(({ s, who }) => (
            <MemberCard key={s.id} s={s} who={who}>
              <ActionForm action={overrideAction} className="flex flex-col gap-2 mt-2">
                <input type="hidden" name="submissionId" value={s.id} />
                <input type="hidden" name="decision" value="accepted" />
                <input name="label" required placeholder="Which bull? e.g. Osborne bull" className={field} />
                <select name="kind" defaultValue="live_bull" className={field}>
                  <option value="live_bull">Live bull (each photo scores)</option>
                  <option value="logo">Logo / brand</option>
                  <option value="word">Word</option>
                  <option value="artwork">Artwork</option>
                  <option value="object">Object</option>
                </select>
                <input name="reason" required placeholder="Reason shown to the player" className={field} />
                <button className="rounded-lg bg-toro-neon py-1.5 font-semibold">Accept after all</button>
              </ActionForm>
            </MemberCard>
          ))}
        </div>
      </details>
    </section>
  );
}
