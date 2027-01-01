"use client";

import { useActionState } from "react";
import { createPlayerAction, resetPasswordAction } from "./actions";

const input = "rounded-lg border border-black/15 px-3 h-11 bg-white min-w-0";

export function CreatePlayerForm() {
  const [state, action, pending] = useActionState(createPlayerAction, undefined);
  return (
    <form action={action} className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:items-center">
      <input name="username" placeholder="username" required className={input} autoCapitalize="none" />
      <input name="password" placeholder="password" required className={input} />
      <button disabled={pending} className="col-span-2 rounded-lg bg-alb-navy text-white px-4 h-11 font-semibold active:scale-95 transition disabled:opacity-60">Add player</button>
      {state?.error && <span className="text-alb-red text-sm">{state.error}</span>}
      {state?.ok && <span className="text-green-700 text-sm">{state.ok}</span>}
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: number }) {
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  return (
    <form action={action} className="flex flex-wrap gap-2 items-center w-full sm:w-auto">
      <input type="hidden" name="userId" value={userId} />
      <input name="password" placeholder="new password" required className={`${input} flex-1 sm:flex-none sm:w-40`} />
      <button disabled={pending} className="rounded-lg border border-black/20 px-4 h-11 text-sm font-semibold active:scale-95 transition disabled:opacity-60">Reset</button>
      {state?.error && <span className="text-alb-red text-sm">{state.error}</span>}
      {state?.ok && <span className="text-green-700 text-sm">{state.ok}</span>}
    </form>
  );
}
