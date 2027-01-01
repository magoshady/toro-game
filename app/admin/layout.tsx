import { requireAdmin } from "@/lib/auth/session";
import { AppHeader } from "@/components/AppHeader";
import { NavLink } from "@/components/NavLink";
import { adminAlerts } from "@/lib/admin/alerts";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const alerts = await adminAlerts();
  const tabs = [
    { href: "/admin/appeals", label: "Appeals", n: alerts.appeals },
    { href: "/admin/groups", label: "Groups", n: alerts.groups },
    { href: "/admin/review", label: "Review", n: alerts.review },
    { href: "/admin/players", label: "Players", n: 0 },
    { href: "/admin/log", label: "Log", n: 0 },
  ];
  return (
    <>
      <AppHeader user={user} alerts={alerts.total} />
      <div className="mx-auto w-full min-w-0 max-w-5xl px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:py-6 flex flex-col gap-5 sm:gap-6 flex-1">
        {/* One swipeable row of tabs on a phone, wrapping on wider screens. */}
        <nav className="-mx-4 px-4 flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible [scrollbar-width:none] py-1">
          {tabs.map((t) => (
            <NavLink key={t.href} href={t.href} className="shrink-0 rounded-full bg-alb-navy/80 text-white px-4 py-2.5 sm:py-1.5 text-sm font-semibold" activeClassName="!bg-alb-navy ring-2 ring-alb-gold">
              {t.label}
              {t.n > 0 && <span className="ml-1.5 rounded-full bg-alb-red px-1.5 text-[11px] font-bold">{t.n}</span>}
            </NavLink>
          ))}
        </nav>
        {children}
      </div>
    </>
  );
}
