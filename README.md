# Modo Albiceleste 🇦🇷📸

**Spot · Snap · Score — 2027.** Players upload original phone photos and videos of anything to do with the Argentina national football team that they come across in real life. Claude judges each one and scores it **1–5 for how random it is**: an Argentina shirt around Sydney (where the players live) is 1 point, the Messi-kissing-the-World-Cup tattoo on a Chinese guy is 5. The scoreboard stays hidden until results are revealed.

(2026 was Modo Toro, the bull hunt. Migration `0004_albiceleste` wiped that game's data and kept the player accounts.)

## How a sighting is judged

1. **Metadata (automatic):** the photo must have a phone make/model and a "date taken" in 2027 (local date). It must not be edited in Photoshop, Lightroom, Snapseed and similar apps, and must not be marked as AI-generated. WhatsApp copies and screenshots fail here.
2. **Repeat check:** the same file, or the same image re-saved, can't score twice.
3. **AI judge (Claude Opus 5.5):** is it really Argentina national team football? Club shirts, other sky-blue teams, Argentina things with no football link, photos of personal screens and AI images don't count. Claude gives **1–5 points** for randomness (who, where, what) and names the sighting.
4. **Repeats:** a *thing* (the same mural, sign, shop display) scores once across everyone; the earliest photo by UTC wins it. Photos taken within 100 m and 15 minutes of each other (by their GPS and time) are also one sighting, person or thing, so several players snapping the same guy at the same party only score once, for whoever shot first. Photos with no location are grouped by the AI only.
5. The admin can change any score, and players can appeal a "No point".

Uploads open **00:00 Sydney time, 1 January 2027** (`GAME_OPENS_AT=2026-12-31T13:00:00Z`) and close **08:00 Sydney time, Saturday 11 December 2027** (`GAME_CLOSES_AT=2027-12-10T21:00:00Z`).

## Deploy on Vercel

1. Push this repo to GitHub and import it in Vercel.
2. In the Vercel project → **Storage**, add a **Neon Postgres** database (sets `DATABASE_URL`) and a **Blob** store (sets `BLOB_READ_WRITE_TOKEN`).
3. In **Settings → Environment Variables**, add:
   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your key from console.anthropic.com |
   | `SESSION_SECRET` | any random string, 32+ characters |
   | `ADMIN_USERNAME` / `ADMIN_PASSWORD` | the first admin login |
   | `GAME_OPENS_AT` | `2026-12-31T13:00:00Z` |
   | `GAME_CLOSES_AT` | `2027-12-10T21:00:00Z` |
4. Create the tables and the admin (from your machine, with the production `DATABASE_URL` in `.env`):
   ```bash
   npx vercel env pull .env
   npm run db:migrate
   npm run seed:admin
   ```
5. Deploy, log in as admin, and add players under **Admin → Players**.

## Admin

- **Groups:** things snapped by more than one player. Pick who gets the points, merge groups the AI kept apart, or split out a photo that isn't the same thing. Every accepted photo has a **Set points** picker (1–5).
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
