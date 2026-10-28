import { Suspense } from "react";
import type { Metadata } from "next";
import { getUserId } from "@/lib/auth";
import { HOUSEHOLD, otherUser } from "@/lib/config";
import { getMyServiceIds, listEntries } from "@/lib/data";
import { splitProviders, titleProviders } from "@/lib/services";
import type { Status } from "@/db/schema";
import { CardGrid, GridSkeleton, TitleCard } from "@/components/title-card";
import { FilterChips } from "@/components/filter-chips";

export const metadata: Metadata = { title: "Library" };

type Params = { status?: string; who?: string; type?: string };

export default function LibraryPage({ searchParams }: PageProps<"/library">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Library</h1>
      <Suspense fallback={<GridSkeleton n={12} />}>
        <Library searchParams={searchParams as Promise<Params>} />
      </Suspense>
    </div>
  );
}

const STATUS_OPTIONS = [
  { value: "watchlist", label: "Watchlist" },
  { value: "watching", label: "Watching" },
  { value: "watched", label: "Watched" },
  { value: "dropped", label: "Dropped" },
];

async function Library({ searchParams }: { searchParams: Promise<Params> }) {
  const [me, params] = await Promise.all([getUserId(), searchParams]);
  const status = (STATUS_OPTIONS.some((o) => o.value === params.status) ? params.status : "watchlist") as Status;
  const partner = otherUser(me);
  const who = params.who === "me" ? [me] : params.who === "partner" ? [partner.id] : HOUSEHOLD.map((u) => u.id);

  const [entries, myIds] = await Promise.all([listEntries(who, [status]), getMyServiceIds()]);
  let rows = entries;
  if (params.type === "movie" || params.type === "tv") rows = rows.filter((e) => e.title.mediaType === params.type);

  // When showing both, collapse to one card per title.
  const seen = new Map<string, { entry: (typeof rows)[number]; who: string[] }>();
  for (const e of rows) {
    const g = seen.get(e.titleId);
    if (g) g.who.push(e.userId);
    else seen.set(e.titleId, { entry: e, who: [e.userId] });
  }
  const items = [...seen.values()];

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <FilterChips basePath="/library" params={params} name="status" options={STATUS_OPTIONS} />
        <FilterChips
          basePath="/library"
          params={params}
          name="who"
          options={[
            { value: "both", label: "Both" },
            { value: "me", label: "Mine" },
            { value: "partner", label: partner.name },
          ]}
        />
        <FilterChips basePath="/library" params={params} name="type" options={[{ value: "all", label: "All" }, { value: "movie", label: "Movies" }, { value: "tv", label: "Series" }]} />
      </div>
      <p className="text-sm text-muted">{items.length} titles</p>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Nothing here yet.</p>
      ) : (
        <CardGrid>
          {items.map(({ entry: e, who: w }) => {
            const { mine, other } = splitProviders(titleProviders(e.title), myIds);
            return (
              <TitleCard
                key={e.titleId}
                id={e.titleId}
                title={e.title.title}
                year={e.title.year}
                posterPath={e.title.posterPath}
                mediaType={e.title.mediaType}
                mine={mine.map((p) => p.name)}
                other={other.map((p) => p.name)}
                who={who.length > 1 ? w : undefined}
                rating={who.length === 1 ? e.rating : undefined}
              />
            );
          })}
        </CardGrid>
      )}
    </>
  );
}
