import "server-only";
import type { Provider } from "@/db/schema";
import { LANGUAGE, REGION } from "./config";
import { mockTmdb } from "./tmdb-mock";

const BASE = "https://api.themoviedb.org/3";

export type MediaType = "movie" | "tv";

export type SearchResult = {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  originalTitle: string | null;
  year: number | null;
  posterPath: string | null;
  overview: string | null;
  popularity: number;
};

export type TitleDetails = SearchResult & {
  backdropPath: string | null;
  genres: string[];
  runtime: number | null;
  seasons: number | null;
  voteAverage: number | null;
  providers: Provider[];
  providersLink: string | null;
};

export async function tmdbFetch<T>(
  path: string,
  params: Record<string, string> = {},
): Promise<T> {
  if (process.env.TMDB_MOCK === "1") return mockTmdb(path, params) as T;

  const token = process.env.TMDB_TOKEN;
  if (!token) throw new Error("TMDB_TOKEN is not set");

  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
  });
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`);
  return res.json() as Promise<T>;
}

type RawResult = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
  popularity?: number;
};

function yearOf(date?: string) {
  const y = date ? parseInt(date.slice(0, 4), 10) : NaN;
  return Number.isFinite(y) ? y : null;
}

function toResult(r: RawResult, mediaType: MediaType): SearchResult {
  return {
    tmdbId: r.id,
    mediaType,
    title: r.title ?? r.name ?? "Untitled",
    originalTitle: r.original_title ?? r.original_name ?? null,
    year: yearOf(r.release_date ?? r.first_air_date),
    posterPath: r.poster_path ?? null,
    overview: r.overview ?? null,
    popularity: r.popularity ?? 0,
  };
}

export async function searchMulti(query: string): Promise<SearchResult[]> {
  const data = await tmdbFetch<{ results: RawResult[] }>("/search/multi", {
    query,
    language: LANGUAGE,
    include_adult: "false",
  });
  return data.results
    .filter((r) => r.media_type === "movie" || r.media_type === "tv")
    .map((r) => toResult(r, r.media_type as MediaType));
}

export async function searchType(
  query: string,
  mediaType: MediaType,
  year?: number,
): Promise<SearchResult[]> {
  const params: Record<string, string> = { query, language: LANGUAGE };
  if (year) params[mediaType === "movie" ? "year" : "first_air_date_year"] = String(year);
  const data = await tmdbFetch<{ results: RawResult[] }>(`/search/${mediaType}`, params);
  return data.results.map((r) => toResult(r, mediaType));
}

type RawProviders = {
  results?: Record<
    string,
    {
      link?: string;
      flatrate?: { provider_id: number; provider_name: string; logo_path: string | null }[];
    }
  >;
};

export function parseProviders(raw: RawProviders | undefined, region = REGION) {
  const r = raw?.results?.[region];
  return {
    providers: (r?.flatrate ?? []).map((p) => ({
      id: p.provider_id,
      name: p.provider_name,
      logo: p.logo_path,
    })),
    link: r?.link ?? null,
  };
}

export async function getDetails(mediaType: MediaType, id: number): Promise<TitleDetails> {
  const raw = await tmdbFetch<
    RawResult & {
      backdrop_path?: string | null;
      genres?: { name: string }[];
      runtime?: number | null;
      episode_run_time?: number[];
      number_of_seasons?: number;
      vote_average?: number;
      "watch/providers"?: RawProviders;
    }
  >(`/${mediaType}/${id}`, {
    language: LANGUAGE,
    append_to_response: "watch/providers",
  });
  const { providers, link } = parseProviders(raw["watch/providers"]);
  return {
    ...toResult(raw, mediaType),
    backdropPath: raw.backdrop_path ?? null,
    genres: (raw.genres ?? []).map((g) => g.name),
    runtime: raw.runtime ?? raw.episode_run_time?.[0] ?? null,
    seasons: raw.number_of_seasons ?? null,
    voteAverage: raw.vote_average ?? null,
    providers,
    providersLink: link,
  };
}

export async function getProviders(mediaType: MediaType, id: number) {
  const raw = await tmdbFetch<RawProviders>(`/${mediaType}/${id}/watch/providers`);
  return parseProviders(raw);
}

// All subscription providers available in the region (for the settings page).
export async function listRegionProviders(): Promise<Provider[]> {
  const [movie, tv] = await Promise.all(
    (["movie", "tv"] as const).map((t) =>
      tmdbFetch<{
        results: { provider_id: number; provider_name: string; logo_path: string | null; display_priorities?: Record<string, number> }[];
      }>(`/watch/providers/${t}`, { watch_region: REGION, language: LANGUAGE }),
    ),
  );
  const byId = new Map<number, Provider & { priority: number }>();
  for (const p of [...movie.results, ...tv.results]) {
    byId.set(p.provider_id, {
      id: p.provider_id,
      name: p.provider_name,
      logo: p.logo_path,
      priority: p.display_priorities?.[REGION] ?? 999,
    });
  }
  return [...byId.values()]
    .sort((a, b) => a.priority - b.priority)
    .map(({ id, name, logo }) => ({ id, name, logo }));
}

// Titles TMDB considers similar to one we liked.
export async function getRecommendations(mediaType: MediaType, id: number): Promise<SearchResult[]> {
  const data = await tmdbFetch<{ results: RawResult[] }>(`/${mediaType}/${id}/recommendations`, {
    language: LANGUAGE,
  });
  return data.results.map((r) => toResult(r, mediaType));
}

// Titles streaming on the given subscription providers in our region.
// "recent": popular and well rated, released in the last few years.
// "top": best rated of all time (skews old).
export async function discoverOnProviders(
  mediaType: MediaType,
  providerIds: number[],
  mode: "recent" | "top",
  page = 1,
): Promise<SearchResult[]> {
  if (providerIds.length === 0) return [];
  const params: Record<string, string> = {
    language: LANGUAGE,
    watch_region: REGION,
    with_watch_providers: providerIds.join("|"),
    with_watch_monetization_types: "flatrate",
    page: String(page),
  };
  if (mode === "recent") {
    const since = new Date(Date.now() - 3 * 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    params[mediaType === "movie" ? "primary_release_date.gte" : "first_air_date.gte"] = since;
    params.sort_by = "popularity.desc";
    params["vote_average.gte"] = "6.8";
    params["vote_count.gte"] = mediaType === "movie" ? "150" : "60";
  } else {
    params.sort_by = "vote_average.desc";
    params["vote_count.gte"] = mediaType === "movie" ? "800" : "300";
  }
  const data = await tmdbFetch<{ results: RawResult[] }>(`/discover/${mediaType}`, params);
  return data.results.map((r) => toResult(r, mediaType));
}
