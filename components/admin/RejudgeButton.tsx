"use client";

import { ActionForm } from "./ActionForm";
import { rejudgeAction } from "@/app/admin/actions";

export function RejudgeButton({ waiting }: { waiting: number }) {
  if (waiting === 0) return null;
  return (
    <ActionForm action={rejudgeAction} className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-100 p-3">
      <span className="text-sm"><strong>{waiting}</strong> waiting for a call. The AI will judge them now and decide.</span>
      <button className="rounded-lg bg-toro-black text-white px-4 py-2 text-sm font-semibold active:scale-95 transition">⚡ Re-judge waiting</button>
    </ActionForm>
  );
}
