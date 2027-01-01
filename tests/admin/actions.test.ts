import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { confirmWinner, mergeIdentities, splitSubmission, renameIdentity, overrideVerdict, setPoints } from "@/lib/admin/actions";
import { Forbidden, type SessionUser } from "@/lib/auth/guards";
import { schema, type DB } from "@/lib/db";
import { freshDb } from "../helpers/db";

let db: DB;
let admin: SessionUser;
let player: SessionUser;
let n = 0;

async function sub(userId: number, takenAt: string, identityId: number | null, status: "accepted" | "pending" = "accepted") {
  const [s] = await db.insert(schema.submissions).values({
    userId, originalUrl: "o", previewUrl: "p", sha256: `h${n++}`, status, reason: "r", takenAtUtc: new Date(takenAt), identityId,
    aiResult: { kind: "thing", identity: "Red Bull logo" },
  }).returning();
  return s;
}
async function ident(label: string, status: "awarded" | "pending" = "pending", kind: "person" | "thing" = "thing") {
  const [i] = await db.insert(schema.identities).values({ label, status, kind }).returning();
  return i;
}
const audit = async () => (await db.select().from(schema.auditLog)).map((a) => a.action);
const getIdent = async (id: number) => (await db.select().from(schema.identities).where(eq(schema.identities.id, id)))[0];

beforeEach(async () => {
  db = await freshDb();
  const [a, p] = await db.insert(schema.users).values([
    { username: "boss", passwordHash: "x", role: "admin" }, { username: "mate", passwordHash: "x" },
  ]).returning();
  admin = { id: a.id, username: a.username, role: "admin" };
  player = { id: p.id, username: p.username, role: "player" };
});

describe("admin actions", () => {
  it("refuses players", async () => {
    const i = await ident("Osborne bull");
    const s = await sub(player.id, "2027-05-01T00:00:00Z", i.id);
    await expect(confirmWinner(db, player, i.id, s.id)).rejects.toThrow(Forbidden);
  });

  it("confirmWinner awards the identity and writes one audit row with before/after", async () => {
    const i = await ident("Osborne bull");
    const s1 = await sub(player.id, "2027-05-01T00:00:00Z", i.id);
    await sub(admin.id, "2027-05-02T00:00:00Z", i.id);
    await confirmWinner(db, admin, i.id, s1.id, "Mate saw it first");
    expect(await getIdent(i.id)).toMatchObject({ status: "awarded", winnerSubmissionId: s1.id, decidedBy: admin.id, decisionNote: "Mate saw it first" });
    const [row] = await db.select().from(schema.auditLog);
    expect(row).toMatchObject({ action: "confirm_winner", before: { status: "pending" }, after: { status: "awarded", winnerSubmissionId: s1.id } });
  });

  it("confirmWinner refuses a submission from another identity", async () => {
    const i = await ident("Osborne bull");
    const other = await ident("Red Bull logo");
    const s = await sub(player.id, "2027-05-01T00:00:00Z", other.id);
    await expect(confirmWinner(db, admin, i.id, s.id)).rejects.toThrow(/not in this group/);
  });

  it("mergeIdentities leaves one identity with all members, awarded to the earliest", async () => {
    const a = await ident("Red Bull logo", "awarded");
    const b = await ident("Red Bull can logo", "awarded");
    const s1 = await sub(player.id, "2027-05-02T00:00:00Z", a.id);
    const s2 = await sub(admin.id, "2027-05-01T00:00:00Z", b.id);
    await mergeIdentities(db, admin, a.id, b.id);
    expect(await db.select().from(schema.identities)).toHaveLength(1);
    const members = await db.select().from(schema.submissions).where(eq(schema.submissions.identityId, a.id));
    expect(members.map((m) => m.id).sort()).toEqual([s1.id, s2.id].sort());
    expect(await getIdent(a.id)).toMatchObject({ status: "awarded", winnerSubmissionId: s2.id });
    expect(await audit()).toEqual(["merge_identities"]);
  });

  it("splitSubmission moves a photo to its own awarded identity", async () => {
    const a = await ident("Osborne bull");
    await sub(player.id, "2027-05-01T00:00:00Z", a.id);
    const s2 = await sub(admin.id, "2027-05-02T00:00:00Z", a.id);
    await splitSubmission(db, admin, s2.id, "It's a different statue");
    const [moved] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s2.id));
    expect(moved.identityId).not.toBe(a.id);
    expect(await getIdent(moved.identityId!)).toMatchObject({ status: "awarded", winnerSubmissionId: s2.id });
    expect(await getIdent(a.id)).toMatchObject({ status: "awarded" });
    expect(await audit()).toEqual(["split_submission"]);
  });

  it("renameIdentity is audited", async () => {
    const a = await ident("Osbourne bul");
    await renameIdentity(db, admin, a.id, "Osborne bull");
    expect((await getIdent(a.id)).label).toBe("Osborne bull");
    expect(await audit()).toEqual(["rename_identity"]);
  });

  it("overrideVerdict accept attaches a review-queue photo to an identity", async () => {
    const s = await sub(player.id, "2027-05-01T00:00:00Z", null, "pending");
    await overrideVerdict(db, admin, s.id, "accepted", "Definitely a bull — look at the build.", { label: "Black bull, Ronda", kind: "person" });
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row).toMatchObject({ status: "accepted", reason: "Definitely a bull — look at the build." });
    expect(await getIdent(row.identityId!)).toMatchObject({ label: "Black bull, Ronda", status: "awarded", winnerSubmissionId: s.id });
    expect(await audit()).toEqual(["override_verdict"]);
  });

  it("overrideVerdict reject detaches the photo and refreshes its old identity", async () => {
    const a = await ident("Osborne bull", "awarded");
    const s = await sub(player.id, "2027-05-01T00:00:00Z", a.id);
    await db.update(schema.identities).set({ winnerSubmissionId: s.id }).where(eq(schema.identities.id, a.id));
    await overrideVerdict(db, admin, s.id, "rejected", "That's a cow.");
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row).toMatchObject({ status: "rejected", identityId: null, reason: "That's a cow." });
    expect(await getIdent(a.id)).toMatchObject({ winnerSubmissionId: null });
  });
});

describe("review queue", () => {
  it("a decision clears the photo's flags so it leaves the queue", async () => {
    const a = await ident("Red Bull logo", "awarded");
    const s = await sub(player.id, "2027-05-01T00:00:00Z", a.id);
    await db.update(schema.submissions).set({ flags: ["new_device_for_player"] }).where(eq(schema.submissions.id, s.id));
    await overrideVerdict(db, admin, s.id, "accepted", "Checked with mate — new phone.", { label: "Red Bull logo", kind: "thing" });
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row.flags).toEqual([]);
    expect(row.identityId).toBe(a.id);
  });
});

describe("rename clash", () => {
  it("explains a name clash instead of a database error", async () => {
    await ident("Osborne bull");
    const b = await ident("Osborne bul");
    await expect(renameIdentity(db, admin, b.id, "OSBORNE BULL")).rejects.toThrow("Another sighting already has that name — merge the two groups instead.");
  });
});

describe("rescuing a rejected photo (review #4)", () => {
  it("admin can accept a photo the AI rejected", async () => {
    const [s] = await db.insert(schema.submissions).values({
      userId: player.id, originalUrl: "o", previewUrl: "p", sha256: "rej1", status: "rejected", reason: "Looks like a cow.",
      takenAtUtc: new Date("2027-05-01T00:00:00Z"), aiResult: { kind: "none", identity: "Brown cow" },
    }).returning();
    await overrideVerdict(db, admin, s.id, "accepted", "That's a bull — look at the scrotum.", { label: "Brown bull, Salamanca", kind: "person" });
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row.status).toBe("accepted");
    expect(await getIdent(row.identityId!)).toMatchObject({ status: "awarded", winnerSubmissionId: s.id });
  });
});

describe("setting points (Review Focus 4)", () => {
  it("changes an accepted sighting's points and logs it", async () => {
    const a = await ident("Messi mural", "awarded");
    const s = await sub(player.id, "2027-05-01T00:00:00Z", a.id);
    await setPoints(db, admin, s.id, 4, "Funnier than the AI thought");
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row.points).toBe(4);
    const [log] = await db.select().from(schema.auditLog);
    expect(log).toMatchObject({ action: "set_points", after: { points: 4 }, note: "Funnier than the AI thought" });
  });

  it("refuses points outside 0–5 or not whole", async () => {
    const s = await sub(player.id, "2027-05-01T00:00:00Z", null);
    for (const p of [-1, 6, 2.5, NaN]) await expect(setPoints(db, admin, s.id, p)).rejects.toThrow("Points must be a whole number from 0 to 5");
  });

  it("lets the admin set an accepted sighting to 0 points", async () => {
    const s = await sub(player.id, "2027-05-01T00:00:00Z", null);
    await setPoints(db, admin, s.id, 0);
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row.points).toBe(0);
  });

  it("refuses points on a photo that isn't accepted", async () => {
    const s = await sub(player.id, "2027-05-01T00:00:00Z", null, "pending");
    await expect(setPoints(db, admin, s.id, 3)).rejects.toThrow("Only accepted sightings have points — accept it first");
  });

  it("only admins can set points", async () => {
    const s = await sub(player.id, "2027-05-01T00:00:00Z", null);
    await expect(setPoints(db, player, s.id, 5)).rejects.toThrow(Forbidden);
  });

  it("accepting a rejected photo takes the admin's points", async () => {
    const [s] = await db.insert(schema.submissions).values({
      userId: player.id, originalUrl: "o", previewUrl: "p", sha256: "rej2", status: "rejected", reason: "Uruguay shirt.",
      takenAtUtc: new Date("2027-05-01T00:00:00Z"), aiResult: { kind: "none", identity: "Sky-blue shirt", points: 0 },
    }).returning();
    await overrideVerdict(db, admin, s.id, "accepted", "That's the 1986 Argentina away kit.", { label: "Man in retro Argentina kit", kind: "person" }, 3);
    const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id));
    expect(row).toMatchObject({ status: "accepted", points: 3 });
  });

  it("rejecting clears points", async () => {
    const a = await ident("Messi mural", "awarded");
    const s = await sub(player.id, "2027-05-01T00:00:00Z", a.id);
    await db.update(schema.submissions).set({ points: 4 }).where(eq(schema.submissions.id, s.id));
    await overrideVerdict(db, admin, s.id, "rejected", "It's a Uruguay shirt.");
    expect((await db.select().from(schema.submissions).where(eq(schema.submissions.id, s.id)))[0].points).toBeNull();
  });
});
