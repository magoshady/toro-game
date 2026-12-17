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

describe("one group per fixed thing", () => {
  it("refuses two thing groups with the same name, any case", async () => {
    const db = await freshDb();
    await db.insert(schema.identities).values({ kind: "thing", label: "Messi mural, Bondi" });
    await expect(db.insert(schema.identities).values({ kind: "thing", label: "messi MURAL, bondi" })).rejects.toThrow();
  });
  it("allows people with the same description", async () => {
    const db = await freshDb();
    await db.insert(schema.identities).values({ kind: "person", label: "Man in Messi shirt" });
    await expect(db.insert(schema.identities).values({ kind: "person", label: "Man in Messi shirt" })).resolves.toBeDefined();
  });
});

describe("0004 fresh-start migration (Review Focus 5)", () => {
  it("wipes 2026 game data, keeps players, and takes the new kinds and points", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const { sql } = await import("drizzle-orm");

    // A copy of the migrations folder that stops before 0004 = the 2026 database.
    const old = fs.mkdtempSync(path.join(os.tmpdir(), "mig-"));
    fs.mkdirSync(path.join(old, "meta"));
    for (const f of fs.readdirSync("drizzle")) if (/^000[0-3]_.*\.sql$/.test(f)) fs.copyFileSync(path.join("drizzle", f), path.join(old, f));
    const journal = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8"));
    journal.entries = journal.entries.filter((e: { idx: number }) => e.idx < 4);
    fs.writeFileSync(path.join(old, "meta", "_journal.json"), JSON.stringify(journal));

    const db = drizzle(new PGlite());
    await migrate(db, { migrationsFolder: old });
    await db.execute(sql`insert into users (username, password_hash) values ('ana', 'x')`);
    await db.execute(sql`insert into identities (kind, label, status) values ('logo', 'Osborne bull', 'awarded'), ('live_bull', 'Black bull', 'awarded')`);
    await db.execute(sql`insert into submissions (user_id, original_url, preview_url, sha256, status, reason, identity_id) values (1, 'o', 'p', 'h', 'accepted', 'r', 1)`);
    await db.execute(sql`insert into appeals (submission_id, user_id, message) values (1, 1, 'pls')`);
    await db.execute(sql`insert into audit_log (actor_id, action, target) values (1, 'x', 'y')`);
    await db.execute(sql`insert into settings (key, value) values ('results_revealed', 'true')`);

    await migrate(db, { migrationsFolder: "./drizzle" });
    const count = async (t: string) => Number(((await db.execute(sql.raw(`select count(*)::int as n from ${t}`))).rows[0] as { n: number }).n);
    expect(await count("users")).toBe(1);
    for (const t of ["submissions", "identities", "appeals", "audit_log", "settings"]) expect(await count(t)).toBe(0);

    await db.execute(sql`insert into identities (kind, label) values ('thing', 'Messi mural')`);
    const sub = await db.execute(sql`insert into submissions (user_id, original_url, preview_url, sha256, status, reason, points) values (1, 'o', 'p', 'h2', 'accepted', 'r', 4) returning id, points`);
    expect(sub.rows[0]).toEqual({ id: 1, points: 4 });
    await expect(db.execute(sql`insert into identities (kind, label) values ('logo', 'x')`)).rejects.toThrow();
  });
});
