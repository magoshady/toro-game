import { asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { CreatePlayerForm, ResetPasswordForm } from "./PlayerForms";

export default async function PlayersPage() {
  await requireAdmin();
  const users = await getDb().select().from(schema.users).orderBy(asc(schema.users.username));
  return (
    <section className="flex flex-col gap-6">
      <h2 className="font-display text-4xl leading-none">Players</h2>
      <CreatePlayerForm />
      <ul className="divide-y divide-black/10 bg-white rounded-xl">
        {users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 p-3 min-w-0">
            <span className="font-semibold break-all">
              {u.username} {u.role === "admin" && <span className="text-xs bg-alb-navy text-alb-gold rounded px-2 py-0.5 ml-1">ADMIN</span>}
            </span>
            <ResetPasswordForm userId={u.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}
