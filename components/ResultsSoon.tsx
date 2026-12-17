import { Logo } from "./Logo";

export function ResultsSoon() {
  return (
    <div className="rounded-3xl bg-alb-navy text-alb-gold min-h-[60vh] flex flex-col items-center justify-center gap-6 p-8 text-center overflow-hidden relative">
      <div className="alb-stripes absolute inset-x-0 top-0 h-2" aria-hidden />
      <Logo size={140} />
      <p className="font-display text-6xl sm:text-7xl leading-[0.9]">RESULTS TO BE ANNOUNCED SOON</p>
      <p className="text-white/60 text-sm">Keep hunting. The scoreboard stays secret until the big reveal.</p>
    </div>
  );
}
