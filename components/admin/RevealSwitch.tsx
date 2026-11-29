"use client";

import { useState } from "react";
import { ActionForm } from "./ActionForm";
import { revealAction } from "@/app/admin/actions";

export function RevealSwitch({ revealed }: { revealed: boolean }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button onClick={() => setArmed(true)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${revealed ? "bg-toro-neon" : "bg-toro-rec text-white"}`}>
        {revealed ? "Results are PUBLIC — hide" : "Reveal results to everyone"}
      </button>
    );
  }
  return (
    <ActionForm action={revealAction} className="flex items-center gap-2">
      <input type="hidden" name="value" value={revealed ? "false" : "true"} />
      <span className="text-sm">{revealed ? "Hide the scoreboard again?" : "Show the scoreboard and decision log to all players?"}</span>
      <button className="rounded-full bg-toro-black text-white px-4 py-1.5 text-sm">Yes</button>
      <button type="button" onClick={() => setArmed(false)} className="text-sm underline">Cancel</button>
    </ActionForm>
  );
}
