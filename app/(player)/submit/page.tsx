import { requireUser } from "@/lib/auth/session";
import { closesAt, isGameOpen } from "@/lib/game/clock";
import { formatSydney } from "@/lib/time";
import { UploadQueue } from "@/components/UploadQueue";
import { Countdown } from "@/components/Countdown";

export default async function SubmitPage() {
  const user = await requireUser();
  const close = closesAt();
  const open = isGameOpen(new Date());
  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl bg-toro-black text-white p-5 flex flex-col gap-1">
        <h1 className="font-display text-5xl leading-none">SUBMIT A TORO</h1>
        {open ? (
          <Countdown closesAt={close.toISOString()} label={`${formatSydney(close)} Sydney time`} />
        ) : (
          <p className="font-display text-3xl text-toro-rec">GAME CLOSED</p>
        )}
      </div>
      {open && (
        <>
          <div className="rounded-xl bg-toro-neon/20 border border-toro-bull p-4 text-sm">
            <strong>iPhone tip:</strong> in the photo picker tap <strong>Options → Location</strong> so your photo keeps where it was
            taken. Always upload the <strong>original</strong> from your camera roll — photos saved from WhatsApp or screenshots
            don&apos;t count.
          </div>
          <UploadQueue userId={user.id} />
        </>
      )}
    </div>
  );
}
