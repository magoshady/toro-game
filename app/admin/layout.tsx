import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { AppHeader } from "@/components/AppHeader";

const tabs = [
  { href: "/admin/groups", label: "Groups" },
  { href: "/admin/review", label: "Review" },
  { href: "/admin/players", label: "Players" },
  { href: "/admin/log", label: "Log" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <>
      <AppHeader user={user} />
      <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-28 sm:pb-6 flex flex-col gap-6">
        <nav className="flex gap-2 flex-wrap">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} className="rounded-full bg-toro-black text-white px-4 py-1.5 text-sm">
              {t.label}
            </Link>
          ))}
        </nav>
        {children}
      </div>
    </>
  );
}
