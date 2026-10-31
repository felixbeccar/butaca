import { Suspense } from "react";
import Link from "next/link";
import { after } from "next/server";
import { listPending, retryPending } from "@/lib/pending";
import { PendingList } from "@/components/pending-list";
import { isRecentArrival } from "@/lib/arrival-window";
import { getUserId } from "@/lib/auth";
import { HOUSEHOLD } from "@/lib/config";
import { countUnrated, getMyServiceIds, listEntries, refreshStaleProviders, type EntryWithTitle } from "@/lib/data";
import { splitProviders, titleProviders } from "@/lib/services";
import type { Title } from "@/db/schema";
import { CardGrid, GridSkeleton, TitleCard } from "@/components/title-card";
import { FilterChips } from "@/components/filter-chips";

type Params = { type?: string; who?: string; len?: string };

export default function TonightPage({ searchParams }: PageProps<"/">) {
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Tonight</h1>
      <Suspense fallback={<GridSkeleton n={12} />}>
        <Tonight searchParams={searchParams as Promise<Params>} />
      </Suspense>
    </div>
  );
}

type Group = { title: Title; who: string[]; watching: boolean; addedAt: number; firstAdded: number };

function groupByTitle(entries: EntryWithTitle[]) {
  const map = new Map<string, Group>();
  for (const e of entries) {
    const g = map.get(e.titleId) ?? { title: e.title, who: [], watching: false, addedAt: 0, firstAdded: Infinity };
    g.who.push(e.userId);
    g.watching ||= e.status === "watching";
    g.addedAt = Math.max(g.addedAt, e.addedAt.getTime());
    g.firstAdded = Math.min(g.firstAdded, e.addedAt.getTime());
    map.set(e.titleId, g);
  }
  return [...map.values()].sort((a, b) => b.addedAt - a.addedAt);
}

function isShort(t: Title) {
  if (!t.runtime) return false;
  return t.mediaType === "movie" ? t.runtime <= 110 : t.runtime <= 35;
}

async function Tonight({ searchParams }: { searchParams: Promise<Params> }) {
  const [me, params] = await Promise.all([getUserId(), searchParams]);
  const [entries, myIds, unrated, pending] = await Promise.all([
    listEntries(HOUSEHOLD.map((u) => u.id), ["watchlist", "watching"]),
    getMyServiceIds(),
    countUnrated(me),
    listPending(),
  ]);
  // Opening the app is also a chance to look again for unmatched titles.
  after(() => retryPending(3).catch(() => {}));

  let groups = groupByTitle(entries);
  const fresh = new Map((await refreshStaleProviders(groups.map((g) => g.title))).map((t) => [t.id, t]));
  groups = groups.map((g) => ({ ...g, title: fresh.get(g.title.id) ?? g.title }));

  if (params.who === "me") groups = groups.filter((g) => g.who.includes(me));
  if (params.type === "movie" || params.type === "tv") groups = groups.filter((g) => g.title.mediaType === params.type);
  if (params.len === "short") groups = groups.filter((g) => isShort(g.title));

  const withSplit = groups.map((g) => ({ ...g, ...splitProviders(titleProviders(g.title), myIds) }));
  const watching = withSplit.filter((g) => g.watching);
  const justArrived = withSplit.filter(
    (g) => !g.watching && g.mine.length > 0 && isRecentArrival(g.title.availableSince, g.firstAdded),
  );
  const arrivedIds = new Set(justArrived.map((g) => g.title.id));
  const ready = withSplit.filter((g) => !g.watching && g.mine.length > 0 && !arrivedIds.has(g.title.id));
  const elsewhere = withSplit.filter((g) => !g.watching && g.mine.length === 0);

  const card = (g: (typeof withSplit)[number]) => (
    <TitleCard
      key={g.title.id}
      id={g.title.id}
      title={g.title.title}
      year={g.title.year}
      posterPath={g.title.posterPath}
      mediaType={g.title.mediaType}
      mine={g.mine.map((p) => p.name)}
      other={g.other.map((p) => p.name)}
      who={g.who}
      subtitle={g.title.runtime ? `${g.title.runtime}m` : undefined}
    />
  );

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <FilterChips basePath="/" params={params} name="who" options={[{ value: "us", label: "Both of us" }, { value: "me", label: "Just me" }]} />
        <FilterChips basePath="/" params={params} name="type" options={[{ value: "all", label: "All" }, { value: "movie", label: "Movies" }, { value: "tv", label: "Series" }]} />
        <FilterChips basePath="/" params={params} name="len" options={[{ value: "any", label: "Any length" }, { value: "short", label: "Short" }]} />
      </div>

      {unrated > 0 && (
        <Link href="/rate" className="flex items-center justify-between rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm">
          <span>
            <strong>{unrated}</strong> watched title{unrated === 1 ? "" : "s"} without a rating. Rating them makes recommendations much better.
          </span>
          <span className="ml-3 shrink-0 font-semibold text-accent">Rate →</span>
        </Link>
      )}

      {groups.length === 0 && pending.length === 0 ? (
        <Empty />
      ) : (
        <>
          {justArrived.length > 0 && <Section title="Just arrived on your services">{justArrived.map(card)}</Section>}
          {watching.length > 0 && <Section title="Continue watching">{watching.map(card)}</Section>}
          <Section title="Ready on your services" hint={ready.length === 0 ? "Nothing on your list is on your services right now." : undefined}>
            {ready.map(card)}
          </Section>
          {elsewhere.length > 0 && (
            <Section title="Waiting: not on your services yet">{elsewhere.map(card)}</Section>
          )}
          {pending.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Still looking for</h2>
              <p className="text-xs text-muted">Recommendations we couldn&apos;t find yet (often not released). Checked daily; added to your list once found.</p>
              <PendingList items={pending.map((p) => ({ id: p.id, name: p.name, by: p.recommendedBy }))} />
            </section>
          )}
        </>
      )}
    </>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{title}</h2>
      {hint ? <p className="text-sm text-muted">{hint}</p> : <CardGrid>{children}</CardGrid>}
    </section>
  );
}

function Empty() {
  return (
    <div className="rounded-2xl border border-dashed border-line p-8 text-center">
      <p className="font-medium">Your watchlist is empty</p>
      <p className="mt-1 text-sm text-muted">Search for something, or import your Netflix history from Settings.</p>
      <Link href="/search" className="mt-4 inline-block rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink">
        Search
      </Link>
    </div>
  );
}
