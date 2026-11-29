import { requireUser } from "@/lib/auth/session";
import { AppHeader } from "@/components/AppHeader";

export default async function PlayerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-5xl px-4 py-6 pb-28 sm:pb-6 flex-1">{children}</main>
    </>
  );
}
