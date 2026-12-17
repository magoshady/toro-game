"use client";

import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  const t = setInterval(cb, 1000);
  return () => clearInterval(t);
};
const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Live countdown to `target`; `until` says what happens then ("uploads open", "uploads close"). */
export function Countdown({ target, until, label, done }: { target: string; until: string; label: string; done: string }) {
  const now = useSyncExternalStore(subscribe, nowSeconds, () => null);
  if (now === null) return null;
  const s = Math.floor(new Date(target).getTime() / 1000) - now;
  if (s <= 0) return <span>{done}</span>;
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (
    <span>
      <span className="font-display text-3xl tabular-nums text-alb-gold">{d}d {h}h {m}m {sec}s</span>{" "}
      <span className="text-xs opacity-70">until {until} · {label}</span>
    </span>
  );
}
