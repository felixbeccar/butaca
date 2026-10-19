# Butaca

Household watch tracker for Felix and Ceci: what we've watched, what's next, and where it's streaming in Spain.

## Phase 1 (this)

- Instant search (TMDB) with Spanish availability; our services highlighted
- Watchlist / watching / watched / dropped, 4-level ratings, "also for partner"
- **Tonight**: our lists filtered to what's on Netflix, Prime Video, Apple TV and Movistar Plus+
- Netflix history import (both CSV formats, per profile) + quick rating queue
- **For you**: Claude picks ~10 titles on our services from ratings + notes, optional mood, just me or both of us
- **Forward to add**: email a recommendation, link or screenshot to the inbound address; Claude extracts the titles, they're added to both lists ("solo" in the subject for just the sender) and you get a reply with where each one streams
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

## Forward-to-add setup (Resend)

1. Resend: add the domain `butaca.felixventures.ai` with receiving enabled and add the DNS records it shows.
2. Resend webhook: `https://<app>/api/inbound/resend`, event `email.received`. Copy the signing secret.
3. Vercel env: `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `INBOUND_ADDRESS`, `APP_URL`.
4. Each person adds the addresses they forward from in Settings. Mail from anyone else is ignored.

## Roadmap

4. Google TV app with per-title deep links into each service.

## Scripts

`npm test` (parser tests) · `npm run typecheck` · `npm run lint` · `npm run build`
