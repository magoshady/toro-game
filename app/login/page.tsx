import { Logo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="flex-1 bg-toro-black text-white flex items-center justify-center p-6">
      <div className="w-full max-w-sm flex flex-col items-center gap-6">
        <Logo size={120} />
        <div className="text-center">
          <h1 className="font-display text-6xl leading-none">MODO TORO</h1>
          <p className="text-toro-neon text-xs font-bold tracking-[0.3em] mt-2">SPOT · SNAP · SCORE</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
