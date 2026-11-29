import { Logo } from "./Logo";

export function PageLoading() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24" role="status" aria-label="Loading">
      <div className="animate-bounce"><Logo size={64} /></div>
      <p className="font-display text-2xl tracking-wide text-black/50">LOADING…</p>
    </div>
  );
}
