import { requireAdmin } from "@/lib/auth/session";
import { AuditList } from "@/components/AuditList";
import { RevealSwitch } from "@/components/admin/RevealSwitch";
import { getResultsRevealed } from "@/lib/game/settings";

export default async function AdminLogPage() {
  await requireAdmin();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-4xl leading-none">Decision log</h2>
        <RevealSwitch revealed={await getResultsRevealed()} />
      </div>
      <p className="text-sm text-black/60">Players can read this log only after results are revealed.</p>
      <AuditList />
    </section>
  );
}
