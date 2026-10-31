import { Suspense } from "react";
import type { Metadata } from "next";
import { getUserId } from "@/lib/auth";
import { getMyServiceIds, listEntries } from "@/lib/data";
import { splitProviders, titleProviders } from "@/lib/services";
import type { Status } from "@/db/schema";
import { CardGrid, GridSkeleton, TitleCard } from "@/components/title-card";
import { FilterChips } from "@/components/filter-chips";

export const metadata: Metadata = { title: "Library" };

type Params = { status?: string; type?: string };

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

  const [entries, myIds] = await Promise.all([listEntries([me], [status]), getMyServiceIds()]);
  const rows = params.type === "movie" || params.type === "tv" ? entries.filter((e) => e.title.mediaType === params.type) : entries;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <FilterChips basePath="/library" params={params} name="status" options={STATUS_OPTIONS} />
        <FilterChips basePath="/library" params={params} name="type" options={[{ value: "all", label: "All" }, { value: "movie", label: "Movies" }, { value: "tv", label: "Series" }]} />
      </div>
      <p className="text-sm text-muted">{rows.length} titles</p>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Nothing here yet.</p>
      ) : (
        <CardGrid>
          {rows.map((e) => {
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
                rating={e.rating}
              />
            );
          })}
        </CardGrid>
      )}
    </>
  );
}
