import {
  pgTable, serial, text, timestamp, integer, real, jsonb, pgEnum, uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const roleEnum = pgEnum("role", ["player", "admin"]);
export const identityKindEnum = pgEnum("identity_kind", ["person", "thing"]);
export const identityStatusEnum = pgEnum("identity_status", ["awarded", "pending"]);
export const submissionStatusEnum = pgEnum("submission_status", ["rejected", "pending", "accepted"]);
export const mediaEnum = pgEnum("media", ["photo", "video"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("player"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const identities = pgTable("identities", {
  id: serial("id").primaryKey(),
  kind: identityKindEnum("kind").notNull(),
  label: text("label").notNull(),
  status: identityStatusEnum("status").notNull().default("pending"),
  winnerSubmissionId: integer("winner_submission_id"),
  decidedBy: integer("decided_by").references(() => users.id),
  decisionNote: text("decision_note"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  // One group per fixed thing (the same mural/sign can't get two groups). People are one group per photo.
  uniqueIndex("identities_label_unique").on(sql`lower(${t.label})`).where(sql`${t.kind} <> 'person'`),
]);

export const submissions = pgTable("submissions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  media: mediaEnum("media").notNull().default("photo"),
  durationS: real("duration_s"),
  originalUrl: text("original_url").notNull(),
  previewUrl: text("preview_url").notNull(),
  sha256: text("sha256").notNull().unique(),
  dhash: text("dhash"),
  takenAtLocal: text("taken_at_local"),
  takenAtUtc: timestamp("taken_at_utc", { withTimezone: true }),
  make: text("make"),
  model: text("model"),
  lat: real("lat"),
  lng: real("lng"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  status: submissionStatusEnum("status").notNull(),
  reason: text("reason").notNull(),
  aiResult: jsonb("ai_result").$type<Record<string, unknown> | null>(),
  flags: jsonb("flags").$type<string[]>().notNull().default([]),
  identityId: integer("identity_id").references(() => identities.id),
  /** 1–5 for how random the sighting is (AI, admin can change). Null until accepted. */
  points: integer("points"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  actorId: integer("actor_id").notNull().references(() => users.id),
  action: text("action").notNull(),
  target: text("target").notNull(),
  before: jsonb("before"),
  after: jsonb("after"),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export type User = typeof users.$inferSelect;
export type Identity = typeof identities.$inferSelect;
export type Submission = typeof submissions.$inferSelect;
export type IdentityKind = Identity["kind"];

export const appealStatusEnum = pgEnum("appeal_status", ["open", "upheld", "denied"]);

/** A player's appeal against a "No point" verdict. One per photo. */
export const appeals = pgTable("appeals", {
  id: serial("id").primaryKey(),
  submissionId: integer("submission_id").notNull().unique().references(() => submissions.id),
  userId: integer("user_id").notNull().references(() => users.id),
  message: text("message").notNull(),
  status: appealStatusEnum("status").notNull().default("open"),
  response: text("response"),
  resolvedBy: integer("resolved_by").references(() => users.id),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Appeal = typeof appeals.$inferSelect;
