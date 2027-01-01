import Link from "next/link";
import { Logo } from "./Logo";
import { NavLink } from "./NavLink";
import { logout } from "@/app/login/actions";
import type { SessionUser } from "@/lib/auth/guards";

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span className="ml-1 inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-alb-red px-1 text-[11px] font-bold text-white">{n}</span>;
}

export function AppHeader({ user, alerts = 0 }: { user: SessionUser; alerts?: number }) {
  const links = [
    { href: "/submit", label: "Submit", icon: "📸" },
    { href: "/photos", label: "My sightings", icon: "🖼️" },
    { href: "/tally", label: "Tally", icon: "🏆" },
    ...(user.role === "admin" ? [{ href: "/admin/groups", label: "Admin", icon: "⚖️", match: "/admin" }] : []),
  ];
  return (
    <>
      <header className="bg-alb-navy text-white sticky top-0 z-20 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center gap-3 sm:gap-4">
          <Link href="/submit" className="flex items-center gap-2 min-w-0">
            <Logo size={36} />
            <span className="font-display text-[26px] sm:text-3xl leading-none tracking-wide whitespace-nowrap">
              MODO <span className="text-alb-celeste">ALBICELESTE</span>
            </span>
          </Link>
          <nav className="hidden sm:flex gap-1 text-sm font-semibold ml-auto items-center">
            {links.map((l) => (
              <NavLink key={l.href} href={l.href} match={l.match} className="rounded-full px-3 py-1.5 hover:bg-white/10" activeClassName="bg-white/15 text-alb-gold">
                {l.label}{l.label === "Admin" && <Badge n={alerts} />}
              </NavLink>
            ))}
          </nav>
          <form action={logout} className="ml-auto sm:ml-0 shrink-0">
            <button className="text-white/60 text-xs py-2 pl-2 max-w-32 truncate">Log out<span className="hidden sm:inline"> ({user.username})</span></button>
          </form>
        </div>
        <div className="alb-stripes h-1.5" aria-hidden />
      </header>
      {/* The navy ::after runs past the bottom edge so no light strip shows under the bar in a saved app. */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-20 bg-alb-navy text-white border-t border-white/10 pb-[env(safe-area-inset-bottom)] after:absolute after:inset-x-0 after:top-full after:h-24 after:bg-alb-navy">
        <ul className="flex">
          {links.map((l) => (
            <li key={l.href} className="flex-1">
              <NavLink href={l.href} match={l.match} className="flex justify-center py-2.5 text-[11px] font-semibold text-white/70" activeClassName="!text-alb-gold"
                innerClassName="flex flex-col items-center gap-0.5 text-center">
                <span className="relative text-xl leading-none" aria-hidden>
                  {l.icon}
                  {l.label === "Admin" && alerts > 0 && <span className="absolute -top-1 -right-3"><Badge n={alerts} /></span>}
                </span>
                <span className="block whitespace-nowrap">{l.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
