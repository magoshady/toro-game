import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export async function loadAppeals() {
  return getDb()
    .select({ a: schema.appeals, s: schema.submissions, who: schema.users.username, group: schema.identities.label })
    .from(schema.appeals)
    .innerJoin(schema.submissions, eq(schema.appeals.submissionId, schema.submissions.id))
    .innerJoin(schema.users, eq(schema.appeals.userId, schema.users.id))
    .leftJoin(schema.identities, eq(schema.submissions.identityId, schema.identities.id))
    .orderBy(desc(schema.appeals.createdAt));
}
