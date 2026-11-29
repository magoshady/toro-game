import Link from "next/link";
import { Logo } from "./Logo";
import { logout } from "@/app/login/actions";
import type { SessionUser } from "@/lib/auth/guards";

export function AppHeader({ user }: { user: SessionUser }) {
  const links = [
    { href: "/submit", label: "Submit", icon: "📸" },
    { href: "/photos", label: "My photos", icon: "🖼️" },
    { href: "/tally", label: "Tally", icon: "🏆" },
    ...(user.role === "admin" ? [{ href: "/admin/groups", label: "Admin", icon: "⚖️" }] : []),
  ];
  return (
    <>
      <header className="bg-toro-black text-white sticky top-0 z-20 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center gap-4">
          <Link href="/submit" className="flex items-center gap-2">
            <Logo size={36} />
            <span className="font-display text-3xl leading-none">MODO TORO</span>
          </Link>
          <nav className="hidden sm:flex gap-4 text-sm font-semibold ml-auto items-center">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className={l.label === "Admin" ? "text-toro-neon" : ""}>{l.label}</Link>
            ))}
          </nav>
          <form action={logout} className="ml-auto sm:ml-0">
            <button className="text-white/60 text-xs py-2">Log out ({user.username})</button>
          </form>
        </div>
      </header>
      {/* Phone tab bar: big thumb targets at the bottom of the screen */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-20 bg-toro-black text-white border-t border-white/10 pb-[env(safe-area-inset-bottom)]">
        <ul className="flex">
          {links.map((l) => (
            <li key={l.href} className="flex-1">
              <Link href={l.href} className="flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold">
                <span className="text-xl leading-none" aria-hidden>{l.icon}</span>
                <span className={l.label === "Admin" ? "text-toro-neon" : ""}>{l.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
