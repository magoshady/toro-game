"use client";

import { useActionState, useState } from "react";
import { appealAction } from "@/app/(player)/photos/actions";

export function AppealButton({ submissionId }: { submissionId: number }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(appealAction, undefined);
  if (state?.ok) return <p className="text-sm font-semibold text-amber-700">⚖️ {state.ok}</p>;
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="self-start rounded-full border-2 border-alb-navy px-5 min-h-11 font-display text-lg active:scale-95 transition">
        APPEAL
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="submissionId" value={submissionId} />
      <textarea name="message" rows={3} placeholder="Why should this count? e.g. that's the 1986 away kit, not Uruguay"
        className="rounded-lg border border-black/20 p-2 text-sm" />
      {state?.error && <p className="text-alb-red text-sm">{state.error}</p>}
      <div className="flex gap-2">
        <button disabled={pending} className="flex-1 rounded-lg bg-alb-navy text-white h-11 font-semibold disabled:opacity-60">
          {pending ? "Sending…" : "Send appeal"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-3 h-11 text-sm underline">Cancel</button>
      </div>
    </form>
  );
}
