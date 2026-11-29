CREATE TYPE "public"."media" AS ENUM('photo', 'video');--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "media" "media" DEFAULT 'photo' NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "duration_s" real;