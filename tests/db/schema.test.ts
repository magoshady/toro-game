import { describe, it, expect } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "@/lib/db/schema";

describe("schema", () => {
  it("defines the five tables", () => {
    const names = [schema.users, schema.identities, schema.submissions, schema.auditLog, schema.settings].map(
      (t) => getTableConfig(t).name,
    );
    expect(names).toEqual(["users", "identities", "submissions", "audit_log", "settings"]);
  });

  it("makes submissions.sha256 unique", () => {
    const col = getTableConfig(schema.submissions).columns.find((c) => c.name === "sha256");
    expect(col?.isUnique).toBe(true);
  });

  it("makes users.username unique", () => {
    const col = getTableConfig(schema.users).columns.find((c) => c.name === "username");
    expect(col?.isUnique).toBe(true);
  });
});

import { freshDb } from "../helpers/db";

describe("migrations", () => {
  it("apply to a fresh Postgres and enforce unique sha256", async () => {
    const db = await freshDb();
    const [u] = await db.insert(schema.users).values({ username: "rodri", passwordHash: "x" }).returning();
    const row = { userId: u.id, originalUrl: "o", previewUrl: "p", sha256: "abc", status: "rejected" as const, reason: "r" };
    await db.insert(schema.submissions).values(row);
    await expect(db.insert(schema.submissions).values(row)).rejects.toThrow();
  });
});
