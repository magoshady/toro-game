"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/admin/actions";

export function ActionForm({
  action, children, className = "",
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className} aria-busy={pending}>
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      {state?.error && <span className="text-toro-rec text-sm">{state.error}</span>}
      {state?.ok && <span className="text-green-700 text-sm">{state.ok}</span>}
    </form>
  );
}
