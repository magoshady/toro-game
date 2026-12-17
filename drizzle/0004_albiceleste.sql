-- Modo Albiceleste 2027: a fresh game. Wipes every 2026 photo, group, appeal, log entry and the reveal switch.
-- Player accounts (users) are kept.
DELETE FROM "appeals";--> statement-breakpoint
DELETE FROM "audit_log";--> statement-breakpoint
DELETE FROM "submissions";--> statement-breakpoint
DELETE FROM "identities";--> statement-breakpoint
DELETE FROM "settings";--> statement-breakpoint
ALTER SEQUENCE "submissions_id_seq" RESTART WITH 1;--> statement-breakpoint
ALTER SEQUENCE "identities_id_seq" RESTART WITH 1;--> statement-breakpoint
ALTER SEQUENCE "appeals_id_seq" RESTART WITH 1;--> statement-breakpoint
ALTER SEQUENCE "audit_log_id_seq" RESTART WITH 1;--> statement-breakpoint
DROP INDEX "identities_label_unique";--> statement-breakpoint
ALTER TABLE "identities" ALTER COLUMN "kind" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."identity_kind";--> statement-breakpoint
CREATE TYPE "public"."identity_kind" AS ENUM('person', 'thing');--> statement-breakpoint
ALTER TABLE "identities" ALTER COLUMN "kind" SET DATA TYPE "public"."identity_kind" USING "kind"::"public"."identity_kind";--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "points" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "identities_label_unique" ON "identities" USING btree (lower("label")) WHERE "identities"."kind" <> 'person';
