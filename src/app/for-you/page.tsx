import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getUserId } from "@/lib/auth";
import { HOUSEHOLD, otherUser } from "@/lib/config";
import { countUnrated, ensureTitle, getMyServiceIds, parseTitleKey } from "@/lib/data";
import { getSavedRecs, type Scope } from "@/lib/recs";
import { splitProviders, titleProviders } from "@/lib/services";
import { FilterChips } from "@/components/filter-chips";
import { Poster } from "@/components/poster";
import { ServiceBadges } from "@/components/service-badges";
import { titleHref } from "@/components/title-card";
import { QuickAdd } from "./quick-add";
import { RecsForm } from "./recs-form";

export const metadata: Metadata = { title: "For you" };
export const maxDuration = 120; // ranking with Claude can take ~30s

export default function ForYouPage({ searchParams }: PageProps<"/for-you">) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">For you</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-surface" />}>
        <ForYou searchParams={searchParams as Promise<{ who?: string }>} />
      </Suspense>
    </div>
  );
}

async function ForYou({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const [me, params] = await Promise.all([getUserId(), searchParams]);
  const scope: Scope = params.who === "me" ? "me" : "both";
  const [saved, myIds, unrated] = await Promise.all([getSavedRecs(me, scope), getMyServiceIds(), countUnrated(me)]);

  const picks = saved
    ? (
        await Promise.all(
          saved.picks.map(async (p) => {
            const key = parseTitleKey(p.id);
            const title = key ? await ensureTitle(key.mediaType, key.tmdbId).catch(() => null) : null;
            return title ? { ...p, title } : null;
          }),
        )
      ).filter((p) => p !== null)
    : [];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips
          basePath="/for-you"
          params={params}
          name="who"
          options={[
            { value: "both", label: `With ${otherUser(me).name}` },
            { value: "me", label: "Just me" },
          ]}
        />
        <Link href="/rate" className="text-sm text-muted underline underline-offset-2">
          Rate more{unrated > 0 ? ` (${unrated} waiting)` : ""}
        </Link>
      </div>

      <RecsForm scope={scope} lastMood={saved?.mood ?? ""} hasResults={!!saved} />

      {saved && (
        <section className="space-y-4">
          {saved.summary && <p className="text-sm italic text-muted">{saved.summary}</p>}
          <ul className="space-y-3">
            {picks.map((p) => {
              const { mine } = splitProviders(titleProviders(p.title), myIds);
              return (
                <li key={p.id} className="flex gap-3 rounded-2xl border border-line bg-surface p-3">
                  <Link href={titleHref(p.id)} className="w-20 shrink-0 sm:w-24">
                    <Poster path={p.title.posterPath} title={p.title.title} size="w185" />
                  </Link>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Link href={titleHref(p.id)} className="block font-medium leading-tight hover:text-accent">
                      {p.title.title}
                    </Link>
                    <p className="text-xs text-muted">
                      {p.title.mediaType === "tv" ? "Series" : "Movie"}
                      {p.title.year ? ` · ${p.title.year}` : ""}
                      {p.title.runtime ? ` · ${p.title.runtime}m${p.title.mediaType === "tv" ? "/ep" : ""}` : ""}
                    </p>
                    <p className="text-sm leading-snug text-text/90">{p.reason}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <ServiceBadges mine={mine.map((x) => x.name)} />
                      <QuickAdd titleId={p.id} together={scope === "both"} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">
            Generated {new Date(saved.generatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" })}
            {scope === "both" ? ` for ${HOUSEHOLD.map((u) => u.name).join(" & ")}` : ""}.
          </p>
        </section>
      )}
    </>
  );
}
