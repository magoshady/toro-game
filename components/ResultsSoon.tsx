import { Logo } from "./Logo";

export function ResultsSoon() {
  return (
    <div className="rounded-3xl bg-toro-black text-toro-neon min-h-[60vh] flex flex-col items-center justify-center gap-6 p-8 text-center">
      <Logo size={140} />
      <p className="font-display text-6xl sm:text-7xl leading-[0.9]">RESULTS TO BE ANNOUNCED SOON</p>
    </div>
  );
}
