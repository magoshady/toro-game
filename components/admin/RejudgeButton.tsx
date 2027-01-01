"use client";

import { ActionForm } from "./ActionForm";
import { rejudgeAction } from "@/app/admin/actions";

export function RejudgeButton({ waiting }: { waiting: number }) {
  if (waiting === 0) return null;
  return (
    <ActionForm action={rejudgeAction} className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-100 p-3">
      <span className="text-sm"><strong>{waiting}</strong> waiting for a call. The AI will judge them now and decide.</span>
      <button className="rounded-lg bg-alb-navy text-white px-4 h-11 sm:h-9 text-sm font-semibold active:scale-95 transition w-full sm:w-auto">⚡ Re-judge waiting</button>
    </ActionForm>
  );
}
