import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getUserId } from "@/lib/auth";
import { otherUser, TMDB_IMG, userName } from "@/lib/config";
import { ensureTitle, entriesForTitle, getMyServiceIds, getMyServices } from "@/lib/data";
import { serviceKey, serviceSearchUrl, splitProviders, titleProviders } from "@/lib/services";
import { Poster } from "@/components/poster";
import { ServiceBadge } from "@/components/service-badges";
import { RATING_EMOJI, STATUS_LABEL } from "@/components/title-card";
import { AvailabilityFix } from "./availability-fix";
import { TitleActions } from "./title-actions";

export default function TitlePage({ params }: PageProps<"/title/[type]/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-surface" />}>
      <TitleView params={params} />
    </Suspense>
  );
}

async function TitleView({ params }: { params: Promise<{ type: string; id: string }> }) {
  const { type, id } = await params;
  if ((type !== "movie" && type !== "tv") || !/^\d+$/.test(id)) notFound();

  const me = await getUserId();
  const title = await ensureTitle(type, Number(id)).catch(() => null);
  if (!title) notFound();

  const [entries, myIds, services] = await Promise.all([entriesForTitle(title.id), getMyServiceIds(), getMyServices()]);
  const { mine, other } = splitProviders(titleProviders(title), myIds);
  const myEntry = entries.find((e) => e.userId === me) ?? null;
  const theirs = entries.find((e) => e.userId !== me) ?? null;
  const partner = otherUser(me);

  const meta = [
    title.mediaType === "tv" ? "Series" : "Movie",
    title.year,
    title.mediaType === "tv" && title.seasons ? `${title.seasons} season${title.seasons > 1 ? "s" : ""}` : null,
    title.runtime ? `${title.runtime} min${title.mediaType === "tv" ? " / ep" : ""}` : null,
    title.voteAverage ? `★ ${title.voteAverage.toFixed(1)}` : null,
  ].filter(Boolean);

  return (
    <article className="space-y-8">
      {title.backdropPath && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[50vh] bg-cover bg-center opacity-25 [mask-image:linear-gradient(to_bottom,black,transparent)]"
          style={{ backgroundImage: `url(${TMDB_IMG}/w1280${title.backdropPath})` }}
        />
      )}

      <div className="flex gap-4 sm:gap-8">
        <Poster path={title.posterPath} title={title.title} size="w500" className="w-28 shrink-0 shadow-2xl sm:w-56" />
        <div className="min-w-0 space-y-3 pt-1">
          <h1 className="text-2xl font-semibold leading-tight tracking-tight sm:text-4xl">{title.title}</h1>
          {title.originalTitle && title.originalTitle !== title.title && (
            <p className="text-sm text-muted">{title.originalTitle}</p>
          )}
          <p className="text-sm text-muted">{meta.join(" · ")}</p>
          {title.genres && title.genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {title.genres.map((g) => (
                <span key={g} className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">
                  {g}
                </span>
              ))}
            </div>
          )}
          {theirs && (
            <p className="text-sm">
              <span className="text-muted">{userName(theirs.userId)}:</span> {STATUS_LABEL[theirs.status]}
              {theirs.rating ? ` ${RATING_EMOJI[theirs.rating]}` : ""}
            </p>
          )}
        </div>
      </div>

      <TitleActions
        titleId={title.id}
        status={myEntry?.status ?? null}
        rating={myEntry?.rating ?? null}
        note={myEntry?.note ?? ""}
        recommendedBy={myEntry?.recommendedBy ?? ""}
        partnerName={partner.name}
      />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Where to watch in Spain</h2>
        {mine.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {mine.map((p) => {
              const direct = title.links?.find((l) => l.service === serviceKey(p.name) && /^https?:\/\//.test(l.url));
              const url = direct?.alt ?? direct?.url ?? serviceSearchUrl(p.name, title.title);
              return url ? (
                <a key={p.id} href={url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-medium hover:border-accent">
                  <ServiceBadge name={p.name} /> Open →
                </a>
              ) : (
                <ServiceBadge key={p.id} name={p.name} />
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted">Not on any of your services right now.</p>
        )}
        {other.length > 0 && (
          <p className="text-sm text-muted">
            Also on: {other.map((p) => p.name).join(", ")}
          </p>
        )}
        <AvailabilityFix
          titleId={title.id}
          services={services}
          manualIds={(title.manualProviders ?? []).map((p) => p.id)}
          open={mine.length === 0}
        />
        {title.providersLink && (
          <a href={title.providersLink} target="_blank" rel="noreferrer" className="inline-block text-xs text-muted underline underline-offset-2">
            All options (rent/buy) via JustWatch
          </a>
        )}
      </section>

      {title.overview && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Overview</h2>
          <p className="max-w-2xl leading-relaxed text-text/90">{title.overview}</p>
        </section>
      )}
    </article>
  );
}
