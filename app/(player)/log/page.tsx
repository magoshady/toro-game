import { requireUser } from "@/lib/auth/session";
import { getResultsRevealed } from "@/lib/game/settings";
import { AuditList } from "@/components/AuditList";
import { ResultsSoon } from "@/components/ResultsSoon";

export default async function PublicLogPage() {
  const user = await requireUser();
  if (user.role !== "admin" && !(await getResultsRevealed())) return <ResultsSoon />;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-5xl leading-none">ADMIN DECISIONS</h1>
      <AuditList />
    </div>
  );
}
