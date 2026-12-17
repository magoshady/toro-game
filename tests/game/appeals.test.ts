import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { createAppeal, resolveAppeal, openAppealCount } from "@/lib/game/appeals";
import { Forbidden, type SessionUser } from "@/lib/auth/guards";
import { schema, type DB } from "@/lib/db";
import { freshDb } from "../helpers/db";

let db: DB;
let admin: SessionUser;
let tati: SessionUser;
let other: SessionUser;
let n = 0;

async function sub(userId: number, status: "accepted" | "rejected" | "pending", identityId: number | null = null, takenAt = "2027-05-01T00:00:00Z") {
  const [s] = await db.insert(schema.submissions).values({
    userId, originalUrl: "o", previewUrl: "p", sha256: `h${n++}`, status, reason: "AI said no", identityId, takenAtUtc: new Date(takenAt),
    aiResult: { kind: "thing", identity: "R.M. Williams logo" },
  }).returning();
  return s;
}

beforeEach(async () => {
  db = await freshDb();
  const [a, t, o] = await db.insert(schema.users).values([
    { username: "boss", passwordHash: "x", role: "admin" }, { username: "tatiana", passwordHash: "x" }, { username: "mate", passwordHash: "x" },
  ]).returning();
  admin = { id: a.id, username: a.username, role: "admin" };
  tati = { id: t.id, username: t.username, role: "player" };
  other = { id: o.id, username: o.username, role: "player" };
});

describe("createAppeal", () => {
  it("lets a player appeal their own rejected photo and the admin sees it", async () => {
    const s = await sub(tati.id, "rejected");
    await createAppeal(db, tati, s.id, "There's a bull in the logo, look closely!");
    expect(await openAppealCount(db)).toBe(1);
  });

  it("refuses an appeal on someone else's photo", async () => {
    const s = await sub(tati.id, "rejected");
    await expect(createAppeal(db, other, s.id, "hmm")).rejects.toThrow("You can only appeal your own photos.");
  });

  it("refuses an appeal on a photo that scored", async () => {
    const [i] = await db.insert(schema.identities).values({ kind: "thing", label: "Osborne bull", status: "awarded" }).returning();
    const s = await sub(tati.id, "accepted", i.id);
    await db.update(schema.identities).set({ winnerSubmissionId: s.id }).where(eq(schema.identities.id, i.id));
    await expect(createAppeal(db, tati, s.id, "why not")).rejects.toThrow("You can only appeal a photo that got no point.");
  });

  it("allows an appeal when someone else's earlier photo took the point", async () => {
    const [i] = await db.insert(schema.identities).values({ kind: "thing", label: "Osborne bull", status: "awarded" }).returning();
    const winner = await sub(other.id, "accepted", i.id, "2027-04-01T00:00:00Z");
    await db.update(schema.identities).set({ winnerSubmissionId: winner.id }).where(eq(schema.identities.id, i.id));
    const mine = await sub(tati.id, "accepted", i.id);
    await expect(createAppeal(db, tati, mine.id, "Mine is a different statue")).resolves.toBeUndefined();
  });

  it("allows only one appeal per photo", async () => {
    const s = await sub(tati.id, "rejected");
    await createAppeal(db, tati, s.id, "one");
    await expect(createAppeal(db, tati, s.id, "two")).rejects.toThrow("You've already appealed this photo.");
  });
});

describe("resolveAppeal", () => {
  it("upholding an appeal on a rejected photo awards it, closes the appeal and is audited", async () => {
    const s = await sub(tati.id, "rejected");
    await createAppeal(db, tati, s.id, "It's a bull!");
    const [appeal] = await db.select().from(schema.appeals);
    await resolveAppeal(db, admin, appeal.id, "upheld", "You're right — that's a bull.", { label: "R.M. Williams logo", kind: "thing" });
    const [a] = await db.select().from(schema.appeals);
    expect(a).toMatchObject({ status: "upheld", response: "You're right — that's a bull.", resolvedBy: admin.id });
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row.status).toBe("accepted");
    const [ident] = await db.select().from(schema.identities).where(eq(schema.identities.id, row.identityId!));
    expect(ident).toMatchObject({ status: "awarded", winnerSubmissionId: s.id });
    expect(await openAppealCount(db)).toBe(0);
    expect((await db.select().from(schema.auditLog)).map((l) => l.action)).toContain("resolve_appeal");
  });

  it("upholding an appeal on a lost contest gives the point to the appellant", async () => {
    const [i] = await db.insert(schema.identities).values({ kind: "thing", label: "Osborne bull", status: "awarded" }).returning();
    const winner = await sub(other.id, "accepted", i.id, "2027-04-01T00:00:00Z");
    await db.update(schema.identities).set({ winnerSubmissionId: winner.id }).where(eq(schema.identities.id, i.id));
    const mine = await sub(tati.id, "accepted", i.id);
    await createAppeal(db, tati, mine.id, "Mate's photo date is wrong");
    const [appeal] = await db.select().from(schema.appeals);
    await resolveAppeal(db, admin, appeal.id, "upheld", "Checked — yours was first.");
    const [ident] = await db.select().from(schema.identities).where(eq(schema.identities.id, i.id));
    expect(ident.winnerSubmissionId).toBe(mine.id);
  });

  it("denying keeps the verdict and records the reply", async () => {
    const s = await sub(tati.id, "rejected");
    await createAppeal(db, tati, s.id, "pls");
    const [appeal] = await db.select().from(schema.appeals);
    await resolveAppeal(db, admin, appeal.id, "denied", "That's a horse, not a bull.");
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row.status).toBe("rejected");
    expect((await db.select().from(schema.appeals))[0]).toMatchObject({ status: "denied", response: "That's a horse, not a bull." });
  });

  it("only the admin can resolve", async () => {
    const s = await sub(tati.id, "rejected");
    await createAppeal(db, tati, s.id, "pls");
    const [appeal] = await db.select().from(schema.appeals);
    await expect(resolveAppeal(db, tati, appeal.id, "upheld", "yes")).rejects.toThrow(Forbidden);
  });
});
