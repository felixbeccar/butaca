# Butaca

Household watch tracker for Felix and Ceci: what we've watched, what's next, and where it's streaming in Spain.

## Phase 1 (this)

- Instant search (TMDB) with Spanish availability; our services highlighted
- Watchlist / watching / watched / dropped, 4-level ratings, "also for partner"
- **Tonight**: our lists filtered to what's on Netflix, Prime Video, Apple TV and Movistar Plus+
- Netflix history import (both CSV formats, per profile) + quick rating queue
- **For you**: Claude picks ~10 titles on our services from ratings + notes, optional mood, just me or both of us
- **Forward to add**: email a recommendation, link or screenshot to the inbound address; Claude extracts the titles, they're added to both lists ("solo" in the subject for just the sender) and you get a reply with where each one streams
- **TV app** (Google TV): watchlist, continue watching and picks on the TV; OK opens the title in Netflix / Prime / Apple TV / Movistar+. Signs in by scanning a QR code
- **Waiting list**: titles not on our services yet are re-checked daily; when one arrives it shows under "Just arrived" and we both get an email. Recommendations that can't be matched yet (unreleased) are kept under "Still looking for" and retried daily
- Installable on iPhone (Safari → Share → Add to Home Screen)

## Stack

Next.js 16 (App Router, Cache Components), Tailwind 4, Drizzle + libSQL (local SQLite file, Turso in production), TMDB API.

## Run locally

```bash
cp .env.example .env.local   # fill in values; TMDB_MOCK=1 works offline
npm install
npm run db:migrate
npm run dev
```

## Deploy (Vercel + Turso, both free tiers)

1. Vercel: **Add New → Project**, import `felixbeccar/butaca`.
2. Database: in the Vercel project, **Storage → Turso** (Marketplace). It sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for you. Alternatively create a DB at turso.tech and set `DATABASE_URL` / `DATABASE_AUTH_TOKEN`.
3. Environment variables: `TMDB_TOKEN`, `APP_PASSWORD`, `SESSION_SECRET` (any random 32+ characters), `ANTHROPIC_API_KEY` (for recommendations).
4. Deploy. Migrations run automatically at build time.

Schema changes: edit `src/db/schema.ts`, run `npm run db:generate`, commit the new file in `drizzle/`.

## Daily check

`vercel.json` schedules `/api/cron/daily` every morning. Set `CRON_SECRET` in Vercel (any random string); Vercel sends it automatically. The digest email goes to the first forwarding address of each person.

## Forward-to-add setup (Resend)

1. Resend: add the domain `butaca.felixventures.ai` with receiving enabled and add the DNS records it shows.
2. Resend webhook: `https://<app>/api/inbound/resend`, event `email.received`. Copy the signing secret.
3. Vercel env: `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `INBOUND_ADDRESS`, `APP_URL`.
4. Each person adds the addresses they forward from in Settings. Mail from anyone else is ignored.

## TV app

`tv-app/` is a small Android TV shell (plain Java, no Gradle) around the `/tv` page. It exposes `window.ButacaTV.open(service, url, title)` to launch streaming apps and routes the Back button to the page.

- Build: `tv-app/build.sh` (downloads a minimal toolchain on first run, outputs `public/tv.apk`). Bump `tv-app/version.txt` for each release.
- Install: on the TV, enable developer options and unknown sources for the Downloader app, then download `https://butaca.felixventures.ai/tv.apk`.
- Sign-in: the TV shows a QR code; scanning it opens `/pair` on a signed-in phone.
- Direct links come from the Streaming Availability API (`STREAMING_AVAILABILITY_KEY`, RapidAPI free tier), with Watchmode as a paid fallback. Without them, Play opens the app's home screen. The TV menu's "Check links" shows which link formats each installed app accepts.
- Signing key: `tv-app/keystore/butaca.p12` is not in git. Updates must be signed with the same key, so keep a copy.

## Roadmap


## Scripts

`npm test` (parser tests) · `npm run typecheck` · `npm run lint` · `npm run build`
