import { Suspense } from "react";
import type { Metadata } from "next";
import { getUserId } from "@/lib/auth";
import { HOUSEHOLD } from "@/lib/config";
import { ensureTitle, getMyServiceIds, listEntries, parseTitleKey, refreshStaleProviders } from "@/lib/data";
import { getSavedRecs } from "@/lib/recs";
import { splitProviders, titleProviders } from "@/lib/services";
import type { Title } from "@/db/schema";
import { TvApp, type TvItem, type TvRow } from "./tv-app";

export const metadata: Metadata = { title: "TV" };

export default function TvPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-bg" />}>
      <TvData />
    </Suspense>
  );
}

function toItem(t: Title, myIds: number[] | null, extra: Partial<TvItem> = {}): TvItem {
  const { mine } = splitProviders(titleProviders(t), myIds);
  return {
    id: t.id,
    title: t.title,
    year: t.year,
    mediaType: t.mediaType,
    posterPath: t.posterPath,
    backdropPath: t.backdropPath,
    overview: t.overview,
    runtime: t.runtime,
    seasons: t.seasons,
    genres: t.genres ?? [],
    services: mine.map((p) => p.name),
    ...extra,
  };
}

async function TvData() {
  await getUserId();
  const [entries, myIds, recs] = await Promise.all([
    listEntries(HOUSEHOLD.map((u) => u.id), ["watchlist", "watching"]),
    getMyServiceIds(),
    getSavedRecs(HOUSEHOLD[0].id, "both"),
  ]);

  // One item per title, whoever added it.
  const byId = new Map<string, { title: Title; watching: boolean }>();
  for (const e of entries) {
    const g = byId.get(e.titleId) ?? { title: e.title, watching: false };
    g.watching ||= e.status === "watching";
    byId.set(e.titleId, g);
  }
  const fresh = new Map((await refreshStaleProviders([...byId.values()].map((g) => g.title), 20)).map((t) => [t.id, t]));
  const listed = [...byId.values()].map((g) => ({ ...g, title: fresh.get(g.title.id) ?? g.title }));

  const watching = listed.filter((g) => g.watching).map((g) => toItem(g.title, myIds, { status: "watching" }));
  const ready = listed
    .filter((g) => !g.watching)
    .sort((a, b) => (b.title.availableSince?.getTime() ?? 0) - (a.title.availableSince?.getTime() ?? 0))
    .map((g) => toItem(g.title, myIds, { status: "watchlist" }))
    .filter((i) => i.services.length > 0);

  const recItems = recs
    ? (
        await Promise.all(
          recs.picks
            .filter((p) => !byId.has(p.id))
            .map(async (p) => {
              const key = parseTitleKey(p.id);
              const t = key ? await ensureTitle(key.mediaType, key.tmdbId).catch(() => null) : null;
              return t ? toItem(t, myIds, { reason: p.reason }) : null;
            }),
        )
      ).filter((i): i is TvItem => !!i && i.services.length > 0)
    : [];

  const rows: TvRow[] = [
    { key: "watching", title: "Continue watching", items: watching },
    { key: "ready", title: "Ready on your services", items: ready },
    { key: "recs", title: "Picked for you both", items: recItems, refreshable: true },
  ].filter((r) => r.items.length > 0 || r.refreshable);

  return <TvApp rows={rows} />;
}
