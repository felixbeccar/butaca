import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { titles, type ServiceKey, type ServiceLink, type Title } from "@/db/schema";
import { REGION } from "./config";
import { isUrl, parseStreamingAvailability, parseWatchmode } from "./deeplinks-parse";
import { serviceKey, titleProviders } from "./services";

const DAY = 24 * 60 * 60 * 1000;
const TTL = 7 * DAY;
// A service of ours with no link yet: try again sooner.
const MISSING_TTL = 1 * DAY;
// Links saved before this were parsed without Prime Video channel support.
const PARSER_UPDATED = Date.parse("2026-11-08T00:00:00Z");

// Per-title links into each streaming app, cached on the title for a week.
// Sources, in order: Streaming Availability API (free tier includes links),
// then Watchmode (links only on paid plans).
// `expected`: the services of ours the title is on, so a missing link is retried daily.
export async function getServiceLinks(title: Title, expected: ServiceKey[] = []): Promise<ServiceLink[]> {
  const cached = title.links ?? null;
  const valid = cached?.every((l) => isUrl(l.url)) ?? false;
  const savedAt = title.linksUpdatedAt?.getTime() ?? 0;
  const missing = expected.some((k) => !cached?.some((l) => l.service === k));
  const ttl = missing ? MISSING_TTL : TTL;
  const fresh = savedAt > PARSER_UPDATED && Date.now() - savedAt < ttl;
  if (cached && valid && fresh) return cached;

  let links: ServiceLink[] | null = null;
  if (process.env.TMDB_MOCK === "1") {
    links = mockLinks(title);
  } else {
    const sources = [
      process.env.STREAMING_AVAILABILITY_KEY ? fetchStreamingAvailability : null,
      process.env.WATCHMODE_API_KEY ? fetchWatchmode : null,
    ].filter((f) => f !== null);
    for (const source of sources) {
      const found = await source(title).catch((err) => {
        console.error("deep link lookup failed", err);
        return null;
      });
      if (found && found.length > 0) {
        links = found;
        break;
      }
      if (found) links = found; // empty but successful: remember that
    }
  }
  if (!links) return (cached ?? []).filter((l) => isUrl(l.url));

  await db.update(titles).set({ links, linksUpdatedAt: new Date() }).where(eq(titles.id, title.id));
  return links;
}

async function fetchStreamingAvailability(title: Title): Promise<ServiceLink[]> {
  const key = process.env.STREAMING_AVAILABILITY_KEY!;
  const direct = key.startsWith("motn-key-");
  const base = direct ? "https://api.movieofthenight.com/v4" : "https://streaming-availability.p.rapidapi.com";
  const headers: Record<string, string> = direct
    ? { "X-API-Key": key }
    : { "X-RapidAPI-Key": key, "X-RapidAPI-Host": "streaming-availability.p.rapidapi.com" };

  const res = await fetch(`${base}/shows/${title.mediaType}/${title.tmdbId}?country=${REGION.toLowerCase()}`, { headers });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Streaming Availability ${res.status}`);
  return parseStreamingAvailability(await res.json(), REGION);
}

async function fetchWatchmode(title: Title): Promise<ServiceLink[]> {
  const url = new URL(`https://api.watchmode.com/v1/title/${title.mediaType}-${title.tmdbId}/sources/`);
  url.searchParams.set("apiKey", process.env.WATCHMODE_API_KEY!);
  url.searchParams.set("regions", REGION);
  const res = await fetch(url);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Watchmode ${res.status}`);
  return parseWatchmode(await res.json(), REGION);
}

function mockLinks(title: Title): ServiceLink[] {
  return titleProviders(title).flatMap((p): ServiceLink[] => {
    const key = serviceKey(p.name);
    if (!key) return [];
    const url =
      key === "netflix" ? `https://www.netflix.com/title/${title.tmdbId}` :
      key === "prime" ? `https://www.primevideo.com/detail/${title.tmdbId}` :
      key === "apple" ? `https://tv.apple.com/es/${title.mediaType === "tv" ? "show" : "movie"}/${title.tmdbId}` :
      "";
    return url ? [{ service: key, name: p.name, url }] : [];
  });
}
