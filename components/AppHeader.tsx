import Link from "next/link";
import { Logo } from "./Logo";
import { logout } from "@/app/login/actions";
import type { SessionUser } from "@/lib/auth/guards";

export function AppHeader({ user }: { user: SessionUser }) {
  return (
    <header className="bg-toro-black text-white">
      <div className="mx-auto max-w-5xl px-4 py-3 flex items-center gap-4">
        <Link href="/submit" className="flex items-center gap-2">
          <Logo size={36} />
          <span className="font-display text-3xl leading-none hidden sm:inline">MODO TORO</span>
        </Link>
        <nav className="flex gap-4 text-sm font-semibold ml-auto items-center">
          <Link href="/submit">Submit</Link>
          <Link href="/photos">My photos</Link>
          <Link href="/tally">Tally</Link>
          {user.role === "admin" && <Link href="/admin/groups" className="text-toro-neon">Admin</Link>}
          <form action={logout}>
            <button className="text-white/60 text-xs">Log out ({user.username})</button>
          </form>
        </nav>
      </div>
    </header>
  );
}
