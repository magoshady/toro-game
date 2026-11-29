# Toro Game — Design

Date: 2026-11-29

## Intent

"Modo Toro" is a year-long game among a group of friends: whoever photographs the most
bulls (toros) during 2026 wins. A bull counts in any form — a live animal, a logo, artwork,
or the written word ("toro"/"toros"/"bull"/"bulls", Spanish or English). At year end the
group needs a fair tally. The app makes an AI the judge so the count isn't argued over,
with a human admin settling contested points.

## Goals

- Each player logs in (username + password) and uploads **original** photos from their phone.
- Every photo gets a verdict — point or no point — **with a reason**.
- A **Tally** tab shows points per player.
- An **Admin portal** shows groups of submissions of the same bull identity and lets the
  admin confirm or change who gets the point.
- Deploy on Vercel.

## Non-goals

- 2FA, email, password reset flows, social login (admin resets passwords).
- Public sign-up (admin creates player accounts).
- Native mobile app; a mobile-friendly web app is enough.
- Real-time chat / notifications.

## Anti-goals (failure even if it "works")

- Points decided by **upload order** instead of when the photo was taken.
- The AI silently awarding a contested point with no human able to override it.
- Accepting photos without verifiable metadata (e.g. WhatsApp-forwarded copies,
  screenshots, downloads).
- Admin able to change points invisibly.

## Scoring rules (as decided by the user)

1. 1 point per bull.
2. Photo must be an original taken with the player's phone, dated in calendar year 2026.
3. Not valid: screenshots, photos of screens, AI-generated images, edited images,
   cows with horns (they are not bulls).
4. **One point per identity across all players.** A brand/logo/product scores once:
   Osborne bull on a red shirt and on a blue shirt = same identity, 1 point total.
   The word "toro" on different products/businesses = different identities
   ("El Toro Bar" ≠ "Toro Cerveza").
5. **Live bulls** score per photo: each distinct photo is its own identity. The exact same
   image submitted twice is invalid.
6. When several players submit the same identity, the point goes to the **earliest
   photo taken** (metadata time), with **location as tiebreaker**. The admin confirms or
   overrides.

## Approaches considered

- **A. Next.js on Vercel + Neon Postgres + Vercel Blob + Claude API (chosen).**
  Real database for grouping/reassigning; storage and DB inside the Vercel account;
  Claude called directly with the user's own Anthropic API key (user preference: no
  Vercel AI Gateway).
- B. Next.js + Supabase (auth/DB/storage in one). Fewer integrations, but auth is
  email-based (would need fake emails) and it's another external account.
- C. No database, JSON files in Blob. Concurrent writes can clobber each other; admin
  merge/split becomes fragile. Rejected.

## Architecture

- **Next.js (App Router, TypeScript)** deployed on Vercel.
- **Neon Postgres** (Vercel Marketplace) via Drizzle ORM.
- **Vercel Blob** for photos. Uploads go **browser → Blob directly** (client upload with
  a server-issued token) to avoid the 4.5 MB serverless body limit.
- **Anthropic SDK** with `ANTHROPIC_API_KEY`, model `claude-opus-5-5` (vision; diligence
  on bull vs cow matters more than cost at this volume).
- **Auth:** username + bcrypt password hash, signed HTTP-only session cookie
  (iron-session). Roles: `player`, `admin`.

Environment variables: `ANTHROPIC_API_KEY`, `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`,
`SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` (seeds the first admin).

## Submission pipeline

### 1. In the browser (before upload)
- Player picks one or many photos (bulk upload queue, processed one at a time with
  per-item status).
- Upload the **original file untouched** to Blob (evidence).
- If HEIC, convert to JPEG in-browser (heic2any) and downscale to ~1568 px long edge as
  a **preview** for display and for Claude (Claude doesn't accept HEIC).
- Show a hint for iPhone users: in the photo picker, tap **Options → include Location**.

### 2. Server: metadata checks (authoritative — re-read from the original, never trust the client)
Parse EXIF/XMP from the original with `exifr` in Node. Auto-reject with a specific reason if:
- **No camera metadata:** missing `Make`/`Model` → "No camera metadata — this looks like a
  screenshot, download, or a chat-forwarded copy. Upload the original from your camera roll."
- **Date:** missing `DateTimeOriginal`, or its local date not in 2026.
- **Edited:** `Software`/XMP `CreatorTool` matches an editing-app list (Photoshop,
  Lightroom, Snapseed, Canva, PicsArt, GIMP, VSCO, Facetune, Pixelmator, …). Phone
  firmware strings (e.g. iOS "18.2") are fine.
- **AI-generated label:** C2PA manifest or XMP `DigitalSourceType` =
  `trainedAlgorithmicMedia` / composite synthetic.
- **Exact duplicate:** SHA-256 of the original matches any existing submission (any player).
- **Same image:** perceptual hash (dHash) within a strict Hamming distance of an existing
  submission → "Same image already submitted by <player>".

Flag (don't reject) for the admin:
- `Make` not a known phone maker (Apple, Samsung, Google, Xiaomi, OnePlus, Huawei,
  Motorola, OPPO, vivo, Sony, Nothing, …) — the rule is "taken with their phone".
- Phone model never before seen for this player (catches an AirDropped friend's original,
  which keeps its EXIF).

Store: taken-at (local + UTC using `OffsetTimeOriginal`, falling back to GPS timestamp),
make, model, GPS lat/lng if present, raw metadata JSON, hashes.

### 3. AI judge (Claude, vision)
Send the preview plus the list of existing identity labels. Ask for structured JSON:

```
{ is_bull: boolean,
  kind: "live_bull" | "logo" | "word" | "artwork" | "object" | "none",
  identity: string,            // canonical, e.g. "Osborne bull", "Red Bull logo",
                               // "word: TORO — El Toro Bar"; or an existing label verbatim
  matches_existing: string|null,
  flags: { screen_photo, screenshot, ai_generated, cow_not_bull, ambiguous },
  confidence: number,
  reason: string }             // one or two sentences shown to the player
```

Prompt rules: be strict. Horns alone don't make a bull — check build, scrotum, nose ring,
context; cows with horns → reject. Valid words: toro/toros/bull/bulls (ES/EN), any
product/business. Logos (Osborne, Red Bull, Lamborghini, Chicago Bulls, etc.) are valid.
Reject photos of screens (moiré, bezels, pixel grid) and AI-generated looking images.
When unsure, set `ambiguous` and send to admin rather than guess.

### 4. Grouping and points
- `live_bull` → each accepted submission gets its own identity (scores on its own).
- Otherwise → attach to the matched identity, or create a new one.
- Identity with one submission → **awarded automatically**.
- Identity with 2+ submissions → **suggested winner** = earliest taken-at (UTC); point is
  **pending** until the admin confirms. Location is shown as tiebreaker (see below).
- Ambiguous AI verdicts → pending admin review.

## Game close & results visibility (user decision)

- Uploads close at **08:00 Sydney time (AEDT, UTC+11), Saturday 12 December 2026** =
  `2026-12-11T21:00:00Z`. Display times in `Australia/Sydney`. Stored as one `GAME_CLOSES_AT` env var (UTC); the server rejects
  uploads after it, and the Submit tab shows a countdown, then "Game closed".
- **Only the admin sees the scoreboard.** Players see a "RESULTS TO BE ANNOUNCED SOON"
  sign in the Tally tab.
- Players still see the verdict and reason for **their own** photos (so they know their
  own count, never anyone else's). Contested points show as "pending".
- The admin decision log is **admin-only** until the admin flips a "Reveal results"
  switch, which opens the scoreboard and the log to everyone.

## Screens

- **Login.**
- **Submit** — drag/drop or pick photos, per-photo progress and verdict with reason.
- **My photos** — everything I've submitted: accepted / pending / rejected + reason.
- **Tally** — players: "RESULTS TO BE ANNOUNCED SOON" until reveal. Admin (and everyone
  after reveal): leaderboard of awarded points, pending count per player, click a player
  to see their accepted photos.
- **Admin**
  - *Groups:* each identity with 2+ submissions, photos side by side with player,
    taken-at, phone, map pin; suggested winner preselected; confirm/change winner with
    a note. Merge two identities; split a submission out to its own identity; rename.
  - *Review queue:* ambiguous / flagged submissions; admin can accept, reject, or
    override any verdict with a note.
  - *Players:* create player, reset password.
  - *Audit log:* every admin decision; admin-only until results are revealed, then
    visible to all players.
  - *Reveal results* switch.

## Data model (sketch)

- `users(id, username unique, password_hash, role, created_at)`
- `submissions(id, user_id, original_url, preview_url, sha256, dhash, taken_at_local,
  taken_at_utc, make, model, lat, lng, metadata jsonb, status, reason, ai_result jsonb,
  flags jsonb, identity_id, created_at)` — status: `rejected | pending | accepted`
- `identities(id, kind, label, status [awarded|pending], winner_submission_id,
  decided_by, decision_note, decided_at)`
- `audit_log(id, actor_id, action, target, before jsonb, after jsonb, note, created_at)`

Points per player = count of identities where `status = awarded` and the winner
submission belongs to that player.

## Branding (chosen by the user)

- Logo: **viewfinder bull** — a green bull head (broad skull, horns, angry brow, forelock,
  nose ring) inside green camera-viewfinder corners with a red "recording" dot, on a black
  rounded square. Source: `docs/brand/modo-toro-icon.svg`. Use it as app icon, favicon
  and PWA icon.
- Palette: black `#111111`, neon green `#5fe36b`, bull green `#4cc45a`, rec red `#ff4d4d`,
  ring/light `#e8e8e8`.
- Wordmark: "MODO TORO" in Bebas Neue, stacked, black on light or white on black.
  Tagline (optional): "SPOT · SNAP · SCORE".
- The group's mascot illustrations (repo root) can decorate empty states/login.

## Calls I made (user may override)

- Admin is one of the players; transparency via the audit log, which everyone sees once
  results are revealed.
- Players see their own verdicts during the game; the decision log stays hidden until reveal.
- Admin creates accounts; no self sign-up.
- **Tiebreak (user decision):** earliest photo by **UTC** taken-at wins. Location is shown
  to the admin as context only.
- Non-phone camera makes and new phone models are flagged, not auto-rejected.
- Claude Opus 5.5 as judge.

## Left to the builder

Exact dHash threshold, editing-app list, UI styling, component library, Drizzle
migrations layout, test strategy (unit tests for metadata rules using the WhatsApp
sample photos in the repo root as known-rejects).
