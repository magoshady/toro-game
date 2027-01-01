import { requireUser } from "@/lib/auth/session";
import { AppHeader } from "@/components/AppHeader";
import { adminAlerts } from "@/lib/admin/alerts";

export default async function PlayerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const alerts = user.role === "admin" ? (await adminAlerts()).total : 0;
  return (
    <>
      <AppHeader user={user} alerts={alerts} />
      <main className="mx-auto w-full min-w-0 max-w-5xl px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:py-6 flex-1">{children}</main>
    </>
  );
}
