import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export async function loadGroups() {
  const db = getDb();
  const rows = await db
    .select({ i: schema.identities, s: schema.submissions, who: schema.users.username })
    .from(schema.identities)
    .innerJoin(schema.submissions, and(eq(schema.submissions.identityId, schema.identities.id), ne(schema.submissions.status, "rejected")))
    .innerJoin(schema.users, eq(schema.submissions.userId, schema.users.id))
    .orderBy(asc(schema.identities.createdAt), asc(schema.submissions.takenAtUtc));
  const groups = new Map<number, { identity: typeof schema.identities.$inferSelect; members: { s: typeof schema.submissions.$inferSelect; who: string }[] }>();
  for (const r of rows) {
    if (!groups.has(r.i.id)) groups.set(r.i.id, { identity: r.i, members: [] });
    groups.get(r.i.id)!.members.push({ s: r.s, who: r.who });
  }
  const all = [...groups.values()];
  return {
    contested: all.filter((g) => g.identity.status === "pending" || g.members.length > 1),
    settled: all.filter((g) => g.identity.status === "awarded" && g.members.length === 1),
    all: all.map((g) => ({ id: g.identity.id, label: g.identity.label })).sort((a, b) => a.label.localeCompare(b.label)),
  };
}

export async function loadReviewQueue() {
  const db = getDb();
  return db
    .select({ s: schema.submissions, who: schema.users.username })
    .from(schema.submissions)
    .innerJoin(schema.users, eq(schema.submissions.userId, schema.users.id))
    .where(
      sql`(${schema.submissions.status} = 'pending' and ${schema.submissions.identityId} is null)
        or (${schema.submissions.status} = 'accepted' and jsonb_array_length(${schema.submissions.flags}) > 0)`,
    )
    .orderBy(asc(schema.submissions.createdAt));
}


export async function loadRejected() {
  const db = getDb();
  return db
    .select({ s: schema.submissions, who: schema.users.username })
    .from(schema.submissions)
    .innerJoin(schema.users, eq(schema.submissions.userId, schema.users.id))
    .where(eq(schema.submissions.status, "rejected"))
    .orderBy(desc(schema.submissions.createdAt));
}
