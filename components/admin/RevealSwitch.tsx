"use client";

import { useState } from "react";
import { ActionForm } from "./ActionForm";
import { revealAction } from "@/app/admin/actions";

export function RevealSwitch({ revealed }: { revealed: boolean }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button onClick={() => setArmed(true)} className={`rounded-full px-4 h-11 sm:h-9 text-sm font-semibold ${revealed ? "bg-alb-gold" : "bg-alb-red text-white"}`}>
        {revealed ? "Results are PUBLIC — hide" : "Reveal results to everyone"}
      </button>
    );
  }
  return (
    <ActionForm action={revealAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="value" value={revealed ? "false" : "true"} />
      <span className="text-sm basis-full sm:basis-auto">{revealed ? "Hide the scoreboard again?" : "Show the scoreboard and decision log to all players?"}</span>
      <button className="rounded-full bg-alb-navy text-white px-5 h-11 sm:h-9 text-sm font-semibold">Yes</button>
      <button type="button" onClick={() => setArmed(false)} className="text-sm underline px-3 h-11 sm:h-9">Cancel</button>
    </ActionForm>
  );
}
