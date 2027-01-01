import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { currentUser } from "@/lib/auth/session";
import { LoginForm } from "./LoginForm";

/** A player who is already signed in goes straight to Submit, the game's home page. */
export default async function LoginPage() {
  if (await currentUser()) redirect("/submit");
  return (
    <main className="flex-1 bg-alb-navy text-white flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="alb-stripes h-2" aria-hidden />
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-sm flex flex-col items-center gap-6">
          <Logo size={120} />
          <div className="text-center">
            <h1 className="font-display text-6xl leading-[0.85] tracking-wide">
              MODO<br /><span className="text-alb-celeste">ALBICELESTE</span>
            </h1>
            <p className="text-alb-gold text-xs font-bold tracking-[0.3em] mt-3">SPOT · SNAP · SCORE · 2027</p>
            <p className="text-white/60 text-sm mt-3">The more random the sighting, the more points.</p>
          </div>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
