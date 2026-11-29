import { getDb, schema } from "@/lib/db";
import { computeTally } from "./tally";

export async function loadTally() {
  const db = getDb();
  const [users, identities, subs] = await Promise.all([
    db.select({ id: schema.users.id, username: schema.users.username }).from(schema.users),
    db.select().from(schema.identities),
    db.select().from(schema.submissions),
  ]);
  return computeTally(users, identities, subs);
}
