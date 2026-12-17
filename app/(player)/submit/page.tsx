import { requireUser } from "@/lib/auth/session";
import { closesAt, gamePhase, opensAt } from "@/lib/game/clock";
import { formatSydney } from "@/lib/time";
import { UploadQueue } from "@/components/UploadQueue";
import { Countdown } from "@/components/Countdown";
import { Rules } from "@/components/Rules";

export default async function SubmitPage() {
  const user = await requireUser();
  const open = opensAt();
  const close = closesAt();
  const phase = gamePhase(new Date());
  const opensLabel = `${formatSydney(open)} Sydney time`;
  const closesLabel = `${formatSydney(close)} Sydney time`;
  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl bg-alb-navy text-white overflow-hidden">
        <div className="alb-stripes h-1.5" aria-hidden />
        <div className="p-5 flex flex-col gap-1">
          <h1 className="font-display text-5xl leading-none">SPOTTED ONE?</h1>
          <p className="text-white/70 text-sm">Anything Argentina football, out in the wild. The more random, the more points.</p>
          {phase === "before" && (
            <Countdown target={open.toISOString()} until="uploads open" label={opensLabel} done="Uploads are open — refresh the page!" />
          )}
          {phase === "open" && <Countdown target={close.toISOString()} until="uploads close" label={closesLabel} done="Game closed" />}
          {phase === "closed" && <p className="font-display text-3xl text-alb-red">GAME CLOSED</p>}
        </div>
      </div>
      {phase !== "closed" && <Rules opensLabel={opensLabel} closesLabel={closesLabel} />}
      {phase === "open" && <UploadQueue userId={user.id} />}
      {phase === "before" && (
        <p className="rounded-2xl bg-white p-5 text-center text-black/60">
          Uploads open at midnight on New Year&apos;s Day. Only photos and videos taken in 2027 count, so start hunting then. 🇦🇷
        </p>
      )}
    </div>
  );
}
