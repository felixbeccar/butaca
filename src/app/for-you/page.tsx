import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getUserId } from "@/lib/auth";
import { countUnrated, ensureTitle, getMyServiceIds, parseTitleKey } from "@/lib/data";
import { getSavedRecs } from "@/lib/recs";
import { splitProviders, titleProviders } from "@/lib/services";
import { Poster } from "@/components/poster";
import { ServiceBadges } from "@/components/service-badges";
import { titleHref } from "@/components/title-card";
import { QuickAdd } from "./quick-add";
import { RecsForm } from "./recs-form";

export const metadata: Metadata = { title: "For you" };
export const maxDuration = 120; // ranking with Claude can take ~30s

export default function ForYouPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">For you</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-surface" />}>
        <ForYou />
      </Suspense>
    </div>
  );
}

async function ForYou() {
  const me = await getUserId();
  const [saved, myIds, unrated] = await Promise.all([getSavedRecs(), getMyServiceIds(), countUnrated(me)]);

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
      <div className="flex justify-end">
        <Link href="/rate" className="text-sm text-muted underline underline-offset-2">
          Rate more{unrated > 0 ? ` (${unrated} waiting)` : ""}
        </Link>
      </div>

      <RecsForm lastMood={saved?.mood ?? ""} hasResults={!!saved} />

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
                      <QuickAdd titleId={p.id} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">
            Generated {new Date(saved.generatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" })}.
          </p>
        </section>
      )}
    </>
  );
}
