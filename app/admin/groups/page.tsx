import { requireAdmin } from "@/lib/auth/session";
import { loadGroups } from "@/lib/admin/queries";
import { ActionForm } from "@/components/admin/ActionForm";
import { MemberCard } from "@/components/admin/MemberCard";
import { confirmWinnerAction, mergeAction, renameAction, splitAction } from "../actions";

const btn = "rounded-lg bg-alb-navy text-white px-3 py-1.5 text-sm";
const field = "rounded-lg border border-black/15 px-3 py-1.5 text-sm bg-white";

export default async function GroupsPage() {
  await requireAdmin();
  const { contested, settled, all } = await loadGroups();
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-4xl">Same-thing groups</h2>
        <p className="text-sm text-black/60">
          Things (murals, signs, shops…) snapped in more than one photo, or waiting for your call. The earliest photo by UTC is preselected. Change any score with the points picker on a photo.
        </p>
      </div>
      {contested.length === 0 && <p className="text-black/50">Nothing to settle right now.</p>}
      {contested.map(({ identity, members }) => (
        <article key={identity.id} className={`rounded-2xl p-4 flex flex-col gap-4 ${identity.status === "pending" ? "bg-amber-100" : "bg-white/60"}`}>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`font-display text-xl px-3 rounded-full ${identity.status === "pending" ? "bg-amber-300" : "bg-alb-gold"}`}>
              {identity.status === "pending" ? "NEEDS YOUR CALL" : "AWARDED"}
            </span>
            <ActionForm action={renameAction} className="flex gap-2 items-center flex-1 min-w-0">
              <input type="hidden" name="identityId" value={identity.id} />
              <input name="label" defaultValue={identity.label} className={`${field} font-semibold w-full sm:w-72 min-w-0`} />
              <button className="text-sm underline">Rename</button>
            </ActionForm>
            <span className="text-xs text-black/50">{identity.kind}</span>
          </div>

          <ActionForm action={confirmWinnerAction} className="flex flex-col gap-3">
            <input type="hidden" name="identityId" value={identity.id} />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {members.map(({ s, who }) => (
                <MemberCard key={s.id} s={s} who={who} highlight={identity.winnerSubmissionId === s.id}>
                  <label className="flex items-center gap-2 font-semibold mt-1">
                    <input type="radio" name="submissionId" value={s.id} defaultChecked={identity.winnerSubmissionId === s.id} required />
                    Points go here
                  </label>
                </MemberCard>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <input name="note" placeholder="Note for the log (optional)" className={`${field} flex-1 min-w-48`} />
              <button className={btn}>Confirm winner</button>
            </div>
          </ActionForm>

          <div className="flex flex-wrap gap-4 items-center text-sm">
            {members.length > 1 &&
              members.map(({ s, who }) => (
                <ActionForm key={s.id} action={splitAction} className="inline-flex gap-1 items-center">
                  <input type="hidden" name="submissionId" value={s.id} />
                  <button className="underline">Not the same thing: split {who}&apos;s photo out</button>
                </ActionForm>
              ))}
            <ActionForm action={mergeAction} className="inline-flex gap-2 items-center">
              <input type="hidden" name="keepId" value={identity.id} />
              <select name="mergeId" className={field} required defaultValue="">
                <option value="" disabled>Same thing as…</option>
                {all.filter((g) => g.id !== identity.id).map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
              </select>
              <button className="underline">Merge into this group</button>
            </ActionForm>
          </div>
        </article>
      ))}

      <details className="rounded-xl bg-white p-4">
        <summary className="font-semibold cursor-pointer">All other sightings ({settled.length}) — awarded automatically, one photo each</summary>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
          {settled.map(({ identity, members }) => (
            <MemberCard key={identity.id} s={members[0].s} who={members[0].who}>
              <ActionForm action={renameAction} className="flex gap-1 items-center mt-1">
                <input type="hidden" name="identityId" value={identity.id} />
                <input name="label" defaultValue={identity.label} className={`${field} w-full`} />
                <button className="text-xs underline">Rename</button>
              </ActionForm>
            </MemberCard>
          ))}
        </div>
      </details>

      <details className="rounded-xl bg-white p-4">
        <summary className="font-semibold cursor-pointer">Merge any two groups</summary>
        <ActionForm action={mergeAction} className="flex flex-wrap gap-2 items-center mt-3">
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
