import { requireAdmin } from "@/lib/auth/session";
import { loadGroups } from "@/lib/admin/queries";
import { ActionForm } from "@/components/admin/ActionForm";
import { MemberCard } from "@/components/admin/MemberCard";
import { confirmWinnerAction, mergeAction, renameAction, splitAction } from "../actions";

const btn = "rounded-lg bg-alb-navy text-white px-4 h-11 sm:h-9 text-sm font-semibold active:scale-95 transition";
const field = "rounded-lg border border-black/15 px-3 h-11 sm:h-9 text-sm bg-white min-w-0";
const link = "underline underline-offset-2 min-h-11 sm:min-h-0 text-left";

export default async function GroupsPage() {
  await requireAdmin();
  const { contested, settled, all } = await loadGroups();
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-4xl leading-none">Same-thing groups</h2>
        <p className="text-sm text-black/60 mt-1">
          Things (murals, signs, shops…) snapped in more than one photo, or waiting for your call. The earliest photo by UTC is preselected (a camera-roll photo&apos;s date counts for at most 3 hours before it was sent). When a camera-roll photo is just ahead of another player&apos;s game-camera shot, the group waits for your call. Change any score with the points picker on a photo.
        </p>
      </div>
      {contested.length === 0 && <p className="text-black/50">Nothing to settle right now.</p>}
      {contested.map(({ identity, members }) => (
        <article key={identity.id} className={`min-w-0 rounded-2xl p-3 sm:p-4 flex flex-col gap-4 ${identity.status === "pending" ? "bg-amber-100" : "bg-white/60"}`}>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className={`shrink-0 font-display text-xl px-3 rounded-full ${identity.status === "pending" ? "bg-amber-300" : "bg-alb-gold"}`}>
              {identity.status === "pending" ? "NEEDS YOUR CALL" : "AWARDED"}
            </span>
            <ActionForm action={renameAction} className="flex gap-2 items-center basis-full sm:basis-auto sm:flex-1 min-w-0 order-last sm:order-none">
              <input type="hidden" name="identityId" value={identity.id} />
              <input name="label" defaultValue={identity.label} className={`${field} font-semibold flex-1 sm:flex-none sm:w-72`} />
              <button className={`${link} text-sm shrink-0`}>Rename</button>
            </ActionForm>
            <span className="text-xs text-black/50">{identity.kind}</span>
          </div>

          <ActionForm action={confirmWinnerAction} className="flex flex-col gap-3">
            <input type="hidden" name="identityId" value={identity.id} />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {members.map(({ s, who }) => (
                <MemberCard key={s.id} s={s} who={who} highlight={identity.winnerSubmissionId === s.id}
                  outscored={identity.status === "awarded" && identity.winnerSubmissionId != null && identity.winnerSubmissionId !== s.id}>
                  <label className="flex items-center gap-2 font-semibold mt-1 min-h-11 rounded-lg bg-alb-gold/15 px-3 cursor-pointer">
                    <input className="h-5 w-5 accent-alb-navy" type="radio" name="submissionId" value={s.id} defaultChecked={identity.winnerSubmissionId === s.id} required />
                    Points go here
                  </label>
                </MemberCard>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <input name="note" placeholder="Note for the log (optional)" className={`${field} flex-1`} />
              <button className={btn}>Confirm winner</button>
            </div>
          </ActionForm>

          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:gap-4 sm:items-center text-sm">
            {members.length > 1 &&
              members.map(({ s, who }) => (
                <ActionForm key={s.id} action={splitAction} className="inline-flex gap-1 items-center">
                  <input type="hidden" name="submissionId" value={s.id} />
                  <button className={link}>Not the same thing: split {who}&apos;s photo out</button>
                </ActionForm>
              ))}
            <ActionForm action={mergeAction} className="flex gap-2 items-center min-w-0">
              <input type="hidden" name="keepId" value={identity.id} />
              <select name="mergeId" className={`${field} flex-1 sm:flex-none sm:max-w-64`} required defaultValue="">
                <option value="" disabled>Same thing as…</option>
                {all.filter((g) => g.id !== identity.id).map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
              </select>
              <button className={`${link} shrink-0`}>Merge into this group</button>
            </ActionForm>
          </div>
        </article>
      ))}

      <details className="rounded-xl bg-white p-3 sm:p-4">
        <summary className="font-semibold cursor-pointer py-1">All other sightings ({settled.length}) — awarded automatically, one photo each</summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 mt-3">
          {settled.map(({ identity, members }) => (
            <MemberCard key={identity.id} s={members[0].s} who={members[0].who}>
              <ActionForm action={renameAction} className="flex gap-2 items-center mt-1">
                <input type="hidden" name="identityId" value={identity.id} />
                <input name="label" defaultValue={identity.label} className={`${field} flex-1`} />
                <button className={`${link} text-sm shrink-0`}>Rename</button>
              </ActionForm>
            </MemberCard>
          ))}
        </div>
      </details>

      <details className="rounded-xl bg-white p-3 sm:p-4">
        <summary className="font-semibold cursor-pointer py-1">Merge any two groups</summary>
        <ActionForm action={mergeAction} className="flex flex-col sm:flex-row sm:flex-wrap gap-2 sm:items-center mt-3">
          <select name="keepId" className={field} required defaultValue="">
            <option value="" disabled>Keep…</option>
            {all.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
          <select name="mergeId" className={field} required defaultValue="">
            <option value="" disabled>…and merge in</option>
            {all.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
          <button className={btn}>Merge</button>
        </ActionForm>
      </details>
    </section>
  );
}
