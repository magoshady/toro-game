# Modo Toro 🐂📸

**Spot · Snap · Score.** The year-end judge for the Modo Toro bull hunt. Players upload original phone photos of bulls they saw in 2026. Claude judges each one, the admin settles contested bulls, and the scoreboard stays hidden until results are revealed.

## How a photo is judged

1. **Metadata (automatic):** the photo must have a phone make/model and a "date taken" in 2026 (local date). It must not be edited in Photoshop, Lightroom, Snapseed and similar apps, and must not be marked as AI-generated. WhatsApp copies and screenshots fail here.
2. **Repeat check:** the same file, or the same image re-saved, can't score twice.
3. **AI judge (Claude Opus 5.5):** is there really a bull? Cows with horns, photos of screens and AI images don't count. Claude also names *which* bull it is ("Osborne bull", "word: TORO — El Toro Bar").
4. **One point per bull:** the same brand/logo scores once across everyone. The word "toro" on a different business is a different bull. Every live-bull photo scores on its own.
5. **Contested bulls** (2+ players) wait for the admin, with the earliest photo by UTC preselected.

Uploads close **08:00 Sydney time, Saturday 12 December 2026** (`GAME_CLOSES_AT=2026-12-11T21:00:00Z`).

## Deploy on Vercel

1. Push this repo to GitHub and import it in Vercel.
2. In the Vercel project → **Storage**, add a **Neon Postgres** database (sets `DATABASE_URL`) and a **Blob** store (sets `BLOB_READ_WRITE_TOKEN`).
3. In **Settings → Environment Variables**, add:
   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your key from console.anthropic.com |
   | `SESSION_SECRET` | any random string, 32+ characters |
   | `ADMIN_USERNAME` / `ADMIN_PASSWORD` | the first admin login |
   | `GAME_CLOSES_AT` | `2026-12-11T21:00:00Z` |
4. Create the tables and the admin (from your machine, with the production `DATABASE_URL` in `.env`):
   ```bash
   npx vercel env pull .env
   npm run db:migrate
   npm run seed:admin
   ```
5. Deploy, log in as admin, and add players under **Admin → Players**.

## Admin

- **Groups:** bulls snapped by more than one player. Pick who gets the point, merge groups the AI kept apart, or split out a photo that isn't the same bull.
- **Review:** photos the AI wasn't sure about or couldn't judge, plus flagged ones (unknown camera, a phone the player never used before).
- **Players:** add players and reset passwords.
- **Log:** every admin decision, plus the **Reveal results** switch. Players only see the scoreboard and this log after the reveal.

## Develop locally

```bash
npm install
cp .env.example .env.local    # set DATABASE_URL=pglite:./.pglite for an embedded local database
npm run seed:admin
npm run dev
npm test
```

Uploads need a real `BLOB_READ_WRITE_TOKEN`, and judging needs `ANTHROPIC_API_KEY`. Try the judge on one photo with `npx tsx scripts/try-judge.ts <photo.jpg>`.
