# Butaca

Household watch tracker for Felix and Ceci: what we've watched, what's next, and where it's streaming in Spain.

## Phase 1 (this)

- Instant search (TMDB) with Spanish availability; our services highlighted
- Watchlist / watching / watched / dropped, 4-level ratings, "also for partner"
- **Tonight**: our lists filtered to what's on Netflix, Prime Video, Apple TV and Movistar Plus+
- Netflix history import (both CSV formats, per profile) + quick rating queue
- Installable on iPhone (Safari → Share → Add to Home Screen)

## Stack

Next.js 16 (App Router, Cache Components), Tailwind 4, Drizzle + libSQL (local SQLite file, Turso in production), TMDB API.

## Run locally

```bash
cp .env.example .env.local   # fill in values; TMDB_MOCK=1 works offline
npm install
npm run db:push
npm run dev
```

## Deploy (Vercel + Turso, both free tiers)

1. TMDB: create an account, request an API key at themoviedb.org/settings/api, copy the **API Read Access Token** → `TMDB_TOKEN`.
2. Turso: `turso db create butaca`, then `turso db show --url butaca` → `DATABASE_URL`, `turso db tokens create butaca` → `DATABASE_AUTH_TOKEN`.
3. Push the schema: `DATABASE_URL=... DATABASE_AUTH_TOKEN=... npm run db:push`.
4. Vercel: import the repo, set `TMDB_TOKEN`, `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `APP_PASSWORD`, `SESSION_SECRET` (`openssl rand -base64 32`).

## Roadmap

2. Email-in: forward a message or screenshot to an address; Claude extracts the title and adds it to the sender's list.
3. AI recommendations from ratings, filtered to our services.
4. Google TV app with per-title deep links into each service.

## Scripts

`npm test` (parser tests) · `npm run typecheck` · `npm run lint` · `npm run build`
