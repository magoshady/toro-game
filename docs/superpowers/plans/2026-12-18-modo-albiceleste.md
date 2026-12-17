# Modo Albiceleste Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-theme the Modo Toro app into Modo Albiceleste 2027: Argentina-football sightings scored 1–5 by randomness, fresh data, new dates and branding.

**Architecture:** Adapt in place. A one-time migration wipes game data and reshapes `identity_kind` (`person | thing`) and adds `submissions.points`. The judge returns points; the pipeline stores them; the tally sums the winning submission's points per awarded group.

**Tech Stack:** Next.js 16.4 App Router, Drizzle + Neon/PGlite, Anthropic SDK (claude-opus-5-5), Vitest, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-18-modo-albiceleste-design.md`

## Global Constraints

- Name "Modo Albiceleste". Points are integers 1–5.
- Taken-date year (local) must be **2027** for photos and videos; one constant `GAME_YEAR = 2027` in `lib/game/clock.ts`.
- Uploads open `2026-12-31T13:00:00Z` (`GAME_OPENS_AT`), close `2027-12-10T21:00:00Z` (`GAME_CLOSES_AT`).
- Users table and passwords are never touched by the migration.
- `person` groups are never matched/merged by label (like old `live_bull`); `thing` groups are unique by lower(label).

## Review Focus

1. AI returns points outside 1–5 or fractional → stored clamped/rounded to 1..5.
2. Upload attempted before 1 Jan 2027 Sydney → refused with a "not open yet" message (ticket not issued).
3. Photo taken 31 Dec 2026 23:59 local → rejected ("only photos taken in 2027 count").
4. Admin sets points on a non-accepted photo → error; points outside 1–5 → error.
5. Migration on a DB with 2026 data → game tables emptied, users kept, new enum works.

---

### Task 1: Schema + wipe migration

**Files:** Modify `lib/db/schema.ts`; Create `drizzle/0004_albiceleste.sql` + journal entry; Test `tests/db/schema.test.ts`.

**Interfaces — Produces:** `identityKindEnum = ["person","thing"]`; `submissions.points: integer | null`; `IdentityKind = "person" | "thing"`.

- [ ] Test `migrations › 0004 wipes game data but keeps users`: insert a user, then confirm a `thing` identity and a submission with `points: 4` insert and read back; user count unchanged.
- [ ] SQL: delete from appeals, audit_log, submissions, identities, settings; drop index `identities_label_unique`; convert `identity_kind` to new enum via `ALTER TYPE ... RENAME` + new type + `ALTER COLUMN ... USING (CASE WHEN kind='live_bull' THEN 'person' ELSE 'thing' END)`; recreate unique index `where kind <> 'person'`; `ALTER TABLE submissions ADD COLUMN points integer`.
- [ ] Run `npx vitest run tests/db` → PASS. Commit.

### Task 2: Clock + metadata year

**Files:** `lib/game/clock.ts`, `lib/judge/metadata.ts`, `lib/judge/video.ts`, tests clock/metadata/video.

**Produces:** `GAME_YEAR`, `opensAt()`, `closesAt()`, `gamePhase(now): "before" | "open" | "closed"`, `isGameOpen(now)`, `class GameNotOpen extends GameClosed` (message "Game not open yet"); `issueTicket` throws `GameNotOpen` before open.

- [ ] Tests: opens at `2026-12-31T13:00:00Z` (12:59:59 → before), closes `2027-12-10T21:00:00Z`; ticket before open rejects; metadata 2026 date → `Taken on 2026-12-31 — only photos taken in 2027 count.`; video same with "recorded".
- [ ] Implement; update fixtures in existing tests from 2026 → 2027 dates. PASS. Commit.

### Task 3: Judge (prompt + schema)

**Files:** `lib/judge/prompt.ts`, `lib/judge/ai.ts`, `tests/judge/ai.test.ts`.

**Produces:** `JudgeSchema = { counts: boolean, kind: "person"|"thing"|"none", identity: string, matches_existing: string|null, points: number, flags: { screen_photo, screenshot, ai_generated, not_football: boolean, ambiguous: boolean }, confidence: number, reason: string }`; video adds `best_frame`.

- [ ] Prompt covers spec "What counts" + 1–5 scoring guidance with the three anchors; reason mentions points. Update tests' sample verdict. PASS. Commit.

### Task 4: Pipeline, points, tally, outcome

**Files:** `lib/game/pipeline.ts`, `rejudge.ts`, `identities.ts`, `tally.ts`, `outcome.ts`, `appeals.ts`, `lib/admin/actions.ts`; tests for each.

**Produces:** `clampPoints(n: unknown): number` (round, clamp 1..5, NaN→1); `decide()` → `Decision.points?: number`; accepted rows store points; tally adds winner's `points ?? 1`; `photoOutcome` label `"+N"`-style: `{ label: "Points!", points: N }` → shows "+N POINTS"; `setPoints(db, actor, submissionId, points, note?)` admin action (accepted only, 1–5, audited `set_points`); `overrideVerdict`/`resolveAppeal` accept optional `points`.

- [ ] Tests: decide clamps 7 → 5 and 2.6 → 3; `not_football` rejects; person never grouped; same `thing` label from two players → earliest wins; tally sums points (4 + 2 = 6); setPoints errors on rejected photo and on 0/6.
- [ ] Implement; replace `live_bull` with `person` everywhere. PASS. Commit.

### Task 5: UI, branding, copy

**Files:** `app/globals.css`, `lib/brand.ts`, `app/icon.svg`, `app/layout.tsx`, `components/*`, `app/(player)/*`, `app/admin/*`, `app/login/page.tsx`, `README.md`, `.env.example`.

- [ ] Palette: celeste `#75AADB`, deep navy `#0B2545` (replaces black), sun gold `#F6B40E`, white, red kept for errors. Rename CSS tokens `toro-*` → `alb-*`.
- [ ] Icon: navy rounded square, celeste/white vertical stripes, gold sun.
- [ ] Copy: "MODO ALBICELESTE", tagline "SPOT · SNAP · SCORE", "Submit a sighting", tally shows points; Rules rewritten (what counts, 1–5 examples, repeats rule, 2027 dates). Submit page shows "OPENS IN" countdown before open.
- [ ] Admin: kind select person/thing; points input on review/appeals/groups with a "Set points" form. 
- [ ] `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npx next build` (local, pglite) all pass. Commit.

### Task 6: Deploy

- [ ] Confirm with the user before pushing (the migration wipes production game data).
- [ ] Set Vercel env `GAME_OPENS_AT`/`GAME_CLOSES_AT` for production; push `main`; check the build log shows `migrate: database is up to date`; smoke-test login on the live URL.
