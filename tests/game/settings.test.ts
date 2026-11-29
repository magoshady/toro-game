import { describe, it, expect, beforeEach } from "vitest";
import { getResultsRevealed, setResultsRevealed } from "@/lib/game/settings";
import { freshDb } from "../helpers/db";
import { schema, type DB } from "@/lib/db";

let db: DB;
let admin: number;
beforeEach(async () => {
  db = await freshDb();
  [{ id: admin }] = await db.insert(schema.users).values({ username: "boss", passwordHash: "x", role: "admin" }).returning();
});

describe("results reveal", () => {
  it("is hidden by default", async () => {
    expect(await getResultsRevealed()).toBe(false);
  });

  it("reveal writes the setting and one audit row", async () => {
    await setResultsRevealed(admin, true);
    expect(await getResultsRevealed()).toBe(true);
    const log = await db.select().from(schema.auditLog);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ action: "reveal_results", after: { revealed: true } });
  });

  it("can be hidden again", async () => {
    await setResultsRevealed(admin, true);
    await setResultsRevealed(admin, false);
    expect(await getResultsRevealed()).toBe(false);
  });
});
