import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/lib/auth";
import { ensureTitle, entriesForTitles, getMyServiceIds, titleKey } from "@/lib/data";
import { splitProviders, titleProviders } from "@/lib/services";
import { searchMulti } from "@/lib/tmdb";

export type SearchHit = {
  id: string;
  mediaType: "movie" | "tv";
  title: string;
  year: number | null;
  posterPath: string | null;
  mine: string[] | null; // provider names on our services; null = not checked
  elsewhere: string[] | null;
  statuses: Record<string, string>; // userId -> status
};

const ENRICH = 8; // fetch availability for the top N results

export async function GET(request: NextRequest) {
  await getUserId();
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });

  const [results, myIds] = await Promise.all([searchMulti(q), getMyServiceIds()]);
  const top = results.slice(0, 20);

  const enriched = await Promise.all(
    top.map(async (r, i) => {
      if (i >= ENRICH) return null;
      try {
        return await ensureTitle(r.mediaType, r.tmdbId);
      } catch {
        return null;
      }
    }),
  );

  const ids = top.map((r) => titleKey(r.mediaType, r.tmdbId));
  const entries = await entriesForTitles(ids);

  const hits: SearchHit[] = top.map((r, i) => {
    const t = enriched[i];
    const split = t ? splitProviders(titleProviders(t), myIds) : null;
    const id = ids[i];
    return {
      id,
      mediaType: r.mediaType,
      title: r.title,
      year: r.year,
      posterPath: r.posterPath,
      mine: split ? split.mine.map((p) => p.name) : null,
      elsewhere: split ? split.other.map((p) => p.name) : null,
      statuses: Object.fromEntries(entries.filter((e) => e.titleId === id).map((e) => [e.userId, e.status])),
    };
  });

  return NextResponse.json({ results: hits });
}
