# Modo Albiceleste (2027) — design

## Intent

The same friends' game as Modo Toro 2026, re-themed for 2027. Players photograph anything to do with the
**Argentina national football team** that they see out in the real world: a person in an Argentina shirt,
the Messi-kissing-the-World-Cup tattoo, a mural, a sticker, a shop sign. Unlike 2026 (0 or 1 point per bull),
**the more random the sighting, the more points**: a Messi tattoo on an Argentinian is worth less than the same
tattoo on a Chinese guy. The existing app, Neon database, Vercel project and player logins are reused; the
2026 game data is wiped and the game starts from scratch.

## Decided with the user

- Name: **Modo Albiceleste**.
- Points: the AI scores every valid sighting **1–5** for how unexpected it is, and explains the score in one line.
  Rough anchors (players live in Sydney, so Sydney is the baseline — changed 18 Dec): 1 = Argentina/Messi shirt
  anywhere in Sydney; 3 = Argentina mural or a pet in a kit; 5 = Messi World Cup tattoo on a Chinese guy. The admin can change any score; players can still appeal.
- Repeats: each **person** is their own sighting (two strangers in shirts both score). A **fixed thing**
  (the same mural, sign, statue, shop display) scores once; the earliest photo (by time taken, UTC) wins it.
  Exact and near-identical images stay blocked.
- Dates: photos/videos must have metadata with a "taken" date in **2027** (local date). Uploads open
  **midnight Sydney, 1 January 2027** (`2026-12-31T13:00:00Z`) and close **08:00 Sydney, Saturday 11 December 2027**
  (`2027-12-10T21:00:00Z`).
- Fresh start: all 2026 submissions, groups, appeals, audit log entries and the reveal switch are wiped.
  Player accounts and passwords stay. The user confirms right before the wipe reaches production.
- The scoreboard stays hidden until the admin reveals it (unchanged).

## What counts (judge rules)

Counts: anything clearly tied to the Argentina national football team (AFA) — shirts/kits (current or retro),
scarves, caps, AFA crest, the three stars, Messi/Maradona/other Argentina players in Argentina context,
tattoos, murals, flags at football events or with football context, stickers, toys, merch, shop signs,
"Vamos Argentina"/"Muchachos" style text. Public displays (billboards, venue screens) count.

Doesn't count: photos of a personal screen, screenshots, AI images (same as 2026); Argentina things with no
football link (a plain flag on a government building, tango, steak, Malbec); other teams' kits (Uruguay's
sky blue, Manchester City, Racing/clubs — a club shirt isn't the national team); Messi in a Barcelona/PSG/
Inter Miami kit alone (he's a club player there — only counts with Argentina context).

## Scoring (1–5) guidance for the AI

Score how surprising the sighting is, looking at **who** (an Argentine fan vs an unexpected person — kid,
grandma, tourist from far away, a celebrity), **where** (Argentina/Argentine community vs a random place far
from Argentina), and **what** (a common shirt vs a tattoo, a homemade item, a bizarre object). 1 = expected,
5 = nobody would believe it. The player-facing reason mentions the score.

## Approaches considered

1. **Adapt the existing app in place (chosen).** Logins, uploads, metadata checks, duplicate detection,
   appeals, admin and hidden scoreboard all carry over; only the judge, scoring, dates, branding and copy change.
2. Fork into a new project — rejected: rebuilds working infrastructure and loses the deployed DB/logins.
3. Keep 0/1 points and add bonus tiers — rejected: the user wants points to grow with randomness.

## How it's built

- **Schema** (migration `0004_albiceleste`): wipe game tables (appeals, submissions, identities, audit_log,
  settings); replace `identity_kind` with `person | thing`; add `submissions.points integer` (1–5, null when
  not scored). Users untouched. Running once via the Drizzle journal = the one-time wipe.
- **Judge**: new prompt + schema: `counts`, `kind: person|thing|none`, `identity`, `matches_existing`,
  `points` (1–5), `flags {screen_photo, screenshot, ai_generated, not_football}`, `confidence`, `reason`.
  Video judge keeps `best_frame`.
- **Pipeline**: `person` behaves like 2026's `live_bull` (never grouped); `thing` like logos/words (grouped by
  label, earliest wins). Accepted submissions store clamped points.
- **Tally**: sum of the winning submission's points per awarded group.
- **Admin**: set points on any accepted photo (audited); accept/uphold forms take points + kind person/thing.
- **Clock**: `GAME_OPENS_AT` / `GAME_CLOSES_AT` with the defaults above; uploads refused before open and after
  close; submit page counts down to whichever is next. Metadata year is a single constant (2027).
- **Branding**: Modo Albiceleste, celeste/white/gold palette, new sun-of-May + stripes icon, copy and rules
  rewritten for the new theme.

## Left to the builder

Exact palette values, icon art, copy wording, how admin edits points in the UI.

## Not in scope

Deleting old 2026 files from Blob storage (harmless; can be emptied from the Vercel dashboard).
