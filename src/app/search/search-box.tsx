"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { setStatus } from "@/app/actions";
import type { SearchHit } from "@/app/api/search/route";
import { Poster } from "@/components/poster";
import { ServiceBadges } from "@/components/service-badges";
import { STATUS_LABEL, titleHref } from "@/components/title-card";
import type { Status } from "@/db/schema";

export function SearchBox() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error(String(res.status));
        setResults((await res.json()).results);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("Search failed. Try again.");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  return (
    <div className="space-y-5">
      <div className="sticky top-0 z-20 -mx-4 bg-bg/90 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur sm:top-14 sm:-mx-6 sm:px-6 sm:pt-2">
        <div className="relative">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4.35-4.35" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              if (e.target.value.trim().length < 2) setResults([]);
            }}
            placeholder="Movies and series…"
            enterKeyHint="search"
            autoCorrect="off"
            className="w-full rounded-2xl border border-line bg-surface py-3.5 pl-12 pr-10 text-base outline-none focus:border-accent"
          />
          {loading && <span className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-muted border-t-transparent" />}
        </div>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {!loading && q.trim().length >= 2 && results.length === 0 && !error && (
        <p className="text-sm text-muted">Nothing found for “{q}”.</p>
      )}

      <ul className="divide-y divide-line">
        {results.map((r) => (
          <ResultRow key={r.id} hit={r} />
        ))}
      </ul>
    </div>
  );
}

function ResultRow({ hit }: { hit: SearchHit }) {
  const [pending, start] = useTransition();
  const [added, setAdded] = useState<Status | null>(null);
  const statuses = Object.values(hit.statuses) as Status[];
  const shown = added ?? statuses[0] ?? null;

  return (
    <li className="flex items-center gap-3 py-3">
      <Link href={titleHref(hit.id)} className="flex min-w-0 flex-1 items-center gap-3">
        <Poster path={hit.posterPath} title={hit.title} size="w154" className="w-14 shrink-0 rounded-lg" />
        <div className="min-w-0 space-y-1">
          <p className="truncate font-medium">{hit.title}</p>
          <p className="text-xs text-muted">
            {hit.mediaType === "tv" ? "Series" : "Movie"}
            {hit.year ? ` · ${hit.year}` : ""}
          </p>
          {hit.mine && <ServiceBadges mine={hit.mine} other={hit.elsewhere ?? []} />}
        </div>
      </Link>
      {shown ? (
        <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-xs text-muted">{STATUS_LABEL[shown]}</span>
      ) : (
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setStatus(hit.id, "watchlist", true);
              setAdded("watchlist");
            })
          }
          className="shrink-0 rounded-full border border-accent/50 px-3 py-1.5 text-xs font-semibold text-accent disabled:opacity-50"
        >
          {pending ? "…" : "+ List"}
        </button>
      )}
    </li>
  );
}
