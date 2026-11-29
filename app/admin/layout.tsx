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
      <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-28 sm:pb-6 flex flex-col gap-6">
        <nav className="flex gap-2 flex-wrap">
          {tabs.map((t) => (
            <NavLink key={t.href} href={t.href} className="rounded-full bg-toro-black/80 text-white px-4 py-1.5 text-sm" activeClassName="!bg-toro-black ring-2 ring-toro-neon">
              {t.label}
              {t.n > 0 && <span className="ml-1.5 rounded-full bg-toro-rec px-1.5 text-[11px] font-bold">{t.n}</span>}
            </NavLink>
          ))}
        </nav>
        {children}
      </div>
    </>
  );
}
