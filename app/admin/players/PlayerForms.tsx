"use client";

import { useActionState } from "react";
import { createPlayerAction, resetPasswordAction } from "./actions";

const input = "rounded-lg border border-black/15 px-3 py-2 bg-white";

export function CreatePlayerForm() {
  const [state, action, pending] = useActionState(createPlayerAction, undefined);
  return (
    <form action={action} className="flex flex-wrap gap-2 items-center">
      <input name="username" placeholder="username" required className={input} autoCapitalize="none" />
      <input name="password" placeholder="password" required className={input} />
      <button disabled={pending} className="rounded-lg bg-toro-black text-white px-4 py-2">Add player</button>
      {state?.error && <span className="text-toro-rec text-sm">{state.error}</span>}
      {state?.ok && <span className="text-green-700 text-sm">{state.ok}</span>}
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: number }) {
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  return (
    <form action={action} className="flex gap-2 items-center">
      <input type="hidden" name="userId" value={userId} />
      <input name="password" placeholder="new password" required className={`${input} w-36`} />
      <button disabled={pending} className="rounded-lg border border-black/20 px-3 py-2 text-sm">Reset</button>
      {state?.error && <span className="text-toro-rec text-sm">{state.error}</span>}
      {state?.ok && <span className="text-green-700 text-sm">{state.ok}</span>}
    </form>
  );
}
