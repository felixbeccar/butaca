import "server-only";
import { searchMulti, searchType, type SearchResult } from "./tmdb";

export function normalizeTitle(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function pickBest(name: string, results: SearchResult[]): SearchResult | null {
  if (results.length === 0) return null;
  const n = normalizeTitle(name);
  const exact = results.filter(
    (r) => normalizeTitle(r.title) === n || (r.originalTitle && normalizeTitle(r.originalTitle) === n),
  );
  const pool = exact.length > 0 ? exact : results.slice(0, 3);
  return pool.reduce((a, b) => (b.popularity > a.popularity ? b : a));
}

// Finds the TMDB title for a free-text name (Netflix history, forwarded messages).
export async function matchTitle(
  name: string,
  kind: "tv" | "movie" | "unknown",
  year?: number,
): Promise<SearchResult | null> {
  if (kind !== "unknown") {
    const hit = pickBest(name, await searchType(name, kind, year));
    if (hit) return hit;
  }
  const hit = pickBest(name, await searchMulti(name));
  if (hit) return hit;
  const i = name.indexOf(": ");
  if (i > 0) return pickBest(name.slice(0, i), await searchType(name.slice(0, i), "tv"));
  return null;
}
