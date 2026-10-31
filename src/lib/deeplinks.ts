import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { titles, type ServiceLink, type Title } from "@/db/schema";
import { REGION } from "./config";
import { isUrl, parseStreamingAvailability, parseWatchmode } from "./deeplinks-parse";
import { serviceKey, titleProviders } from "./services";

const TTL = 7 * 24 * 60 * 60 * 1000;

// Per-title links into each streaming app, cached on the title for a week.
// Sources, in order: Streaming Availability API (free tier includes links),
// then Watchmode (links only on paid plans).
export async function getServiceLinks(title: Title): Promise<ServiceLink[]> {
  const cached = title.links ?? null;
  const valid = cached?.every((l) => isUrl(l.url)) ?? false;
  const fresh = title.linksUpdatedAt && Date.now() - title.linksUpdatedAt.getTime() < TTL;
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
