"use client";

import { useActionState } from "react";
import { login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="flex flex-col gap-3 w-full">
      <input name="username" placeholder="Username" autoCapitalize="none" autoComplete="username" required
        className="rounded-xl bg-white/10 px-4 py-3 text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-toro-neon" />
      <input name="password" type="password" placeholder="Password" autoComplete="current-password" required
        className="rounded-xl bg-white/10 px-4 py-3 text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-toro-neon" />
      {state?.error && <p className="text-toro-rec text-sm">{state.error}</p>}
      <button disabled={pending} className="rounded-xl bg-toro-neon text-toro-black font-display text-2xl py-3 disabled:opacity-60">
        {pending ? "…" : "LET'S GO"}
      </button>
    </form>
  );
}
