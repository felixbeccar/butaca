import Link from "next/link";
import type { Status } from "@/db/schema";
import { userName } from "@/lib/config";
import { Poster } from "./poster";
import { ServiceBadges } from "./service-badges";

export const STATUS_LABEL: Record<Status, string> = {
  watchlist: "Watchlist",
  watching: "Watching",
  watched: "Watched",
  dropped: "Dropped",
};

export const RATING_EMOJI = { 1: "👎", 2: "😐", 3: "👍", 4: "❤️" } as const;

export function titleHref(id: string) {
  return `/title/${id.replace(":", "/")}`;
}

export function TitleCard({
  id,
  title,
  year,
  posterPath,
  mediaType,
  mine,
  other,
  who,
  rating,
  subtitle,
}: {
  id: string;
  title: string;
  year: number | null;
  posterPath: string | null;
  mediaType: "movie" | "tv";
  mine: string[];
  other?: string[];
  who?: string[]; // user ids that have this on their list
  rating?: number | null;
  subtitle?: string;
}) {
  return (
    <Link href={titleHref(id)} className="group block focus:outline-none">
      <div className="relative transition group-hover:-translate-y-0.5 group-focus-visible:ring-2 group-focus-visible:ring-accent rounded-xl">
        <Poster path={posterPath} title={title} />
        {rating ? (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-black/70 px-1.5 py-0.5 text-xs">
            {RATING_EMOJI[rating as 1 | 2 | 3 | 4]}
          </span>
        ) : null}
        {who && who.length > 0 ? (
          <span className="absolute left-1.5 top-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium">
            {who.length > 1 ? "Both" : userName(who[0])}
          </span>
        ) : null}
      </div>
      <div className="mt-2 space-y-1">
        <p className="line-clamp-1 text-sm font-medium">{title}</p>
        <p className="text-[11px] text-muted">
          {mediaType === "tv" ? "Series" : "Movie"}
          {year ? ` · ${year}` : ""}
          {subtitle ? ` · ${subtitle}` : ""}
        </p>
        <ServiceBadges mine={mine} other={other} />
      </div>
    </Link>
  );
}

export function CardGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">{children}</div>;
}

export function GridSkeleton({ n = 6 }: { n?: number }) {
  return (
    <CardGrid>
      {Array.from({ length: n }, (_, i) => (
        <div key={i}>
          <div className="aspect-[2/3] animate-pulse rounded-xl bg-surface-2" />
          <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-surface-2" />
        </div>
      ))}
    </CardGrid>
  );
}
