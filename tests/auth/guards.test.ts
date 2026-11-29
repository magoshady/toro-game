import { describe, it, expect, beforeEach } from "vitest";
import { assertAdmin, Forbidden, type SessionUser } from "@/lib/auth/guards";
import { createPlayer, resetPassword, normalizeUsername, authenticate } from "@/lib/auth/players";
import { freshDb } from "../helpers/db";
import { schema, type DB } from "@/lib/db";

const admin: SessionUser = { id: 1, username: "boss", role: "admin" };

describe("assertAdmin", () => {
  it("rejects a player", () => {
    expect(() => assertAdmin({ id: 2, username: "p", role: "player" })).toThrow(Forbidden);
  });
  it("rejects no user", () => {
    expect(() => assertAdmin(null)).toThrow(Forbidden);
  });
  it("passes an admin", () => {
    expect(assertAdmin(admin).id).toBe(1);
  });
});

describe("normalizeUsername", () => {
  it("lowercases and trims", () => expect(normalizeUsername("  Rodri_9 ")).toBe("rodri_9"));
  it("rejects bad characters", () => expect(() => normalizeUsername("ro dri")).toThrow());
  it("rejects too short", () => expect(() => normalizeUsername("ab")).toThrow());
});

describe("players", () => {
  let db: DB;
  let adminId: number;
  beforeEach(async () => {
    db = await freshDb();
    const [a] = await db.insert(schema.users).values({ username: "boss", passwordHash: "x", role: "admin" }).returning();
    adminId = a.id;
  });

  it("admin creates a player who can then log in, and it is audited", async () => {
    await createPlayer(db, adminId, "Mate", "bullseye");
    expect((await authenticate(db, "mate", "bullseye"))?.username).toBe("mate");
    expect(await authenticate(db, "mate", "wrong")).toBeNull();
    const log = await db.select().from(schema.auditLog);
    expect(log.map((l) => l.action)).toEqual(["create_player"]);
  });

  it("reset password replaces the old one", async () => {
    const p = await createPlayer(db, adminId, "mate", "old-pass");
    await resetPassword(db, adminId, p.id, "new-pass");
    expect(await authenticate(db, "mate", "old-pass")).toBeNull();
    expect(await authenticate(db, "mate", "new-pass")).not.toBeNull();
  });
});
