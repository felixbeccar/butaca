import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { titles, type ServiceLink, type Title } from "@/db/schema";
import { REGION } from "./config";
import { serviceKey, titleProviders } from "./services";

const TTL = 7 * 24 * 60 * 60 * 1000;

type WatchmodeSource = {
  name?: string;
  type?: string; // sub | free | rent | buy | tve
  region?: string;
  web_url?: string | null;
  android_url?: string | null;
};

// Per-title links into each streaming app. Watchmode accepts TMDB ids as
// "movie-603" / "tv-1396". Free tier is ~1,000 calls/month, so results are
// cached on the title for a week.
export async function getServiceLinks(title: Title): Promise<ServiceLink[]> {
  const fresh = title.linksUpdatedAt && Date.now() - title.linksUpdatedAt.getTime() < TTL;
  if (title.links && fresh) return title.links;

  let links: ServiceLink[] | null = null;
  if (process.env.TMDB_MOCK === "1") {
    links = mockLinks(title);
  } else if (process.env.WATCHMODE_API_KEY) {
    links = await fetchWatchmode(title).catch((err) => {
      console.error("watchmode lookup failed", err);
      return null;
    });
  }
  if (!links) return title.links ?? [];

  await db.update(titles).set({ links, linksUpdatedAt: new Date() }).where(eq(titles.id, title.id));
  return links;
}

async function fetchWatchmode(title: Title): Promise<ServiceLink[]> {
  const url = new URL(`https://api.watchmode.com/v1/title/${title.mediaType}-${title.tmdbId}/sources/`);
  url.searchParams.set("apiKey", process.env.WATCHMODE_API_KEY!);
  url.searchParams.set("regions", REGION);
  const res = await fetch(url);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Watchmode ${res.status}`);
  const sources = (await res.json()) as WatchmodeSource[];

  const out: ServiceLink[] = [];
  for (const s of Array.isArray(sources) ? sources : []) {
    if (s.region && s.region !== REGION) continue;
    if (s.type && s.type !== "sub" && s.type !== "free") continue;
    const key = s.name ? serviceKey(s.name) : null;
    const link = s.android_url || s.web_url;
    if (!key || !link || out.some((o) => o.service === key)) continue;
    out.push({ service: key, name: s.name!, url: link });
  }
  return out;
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
