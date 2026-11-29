import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

const KEY = "results_revealed";

export async function getResultsRevealed(): Promise<boolean> {
  const [row] = await getDb().select().from(schema.settings).where(eq(schema.settings.key, KEY));
  return row?.value === true;
}

export async function setResultsRevealed(actorId: number, value: boolean): Promise<void> {
  const before = await getResultsRevealed();
  await getDb().transaction(async (tx) => {
    await tx.insert(schema.settings).values({ key: KEY, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value } });
    await writeAudit(tx, { actorId, action: value ? "reveal_results" : "hide_results", target: "settings:results_revealed", before: { revealed: before }, after: { revealed: value } });
  });
}
