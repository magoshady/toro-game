import { schema, type DB } from "@/lib/db";

type Tx = Pick<DB, "insert">;

export async function writeAudit(
  tx: Tx,
  entry: { actorId: number; action: string; target: string; before?: unknown; after?: unknown; note?: string | null },
) {
  await tx.insert(schema.auditLog).values({
    actorId: entry.actorId,
    action: entry.action,
    target: entry.target,
    before: entry.before ?? null,
    after: entry.after ?? null,
    note: entry.note ?? null,
  });
}
