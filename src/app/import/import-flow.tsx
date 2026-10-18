"use client";

import { useState } from "react";
import Link from "next/link";
import Papa from "papaparse";
import { importBatch, type ImportResult } from "@/app/actions";
import { HOUSEHOLD, type UserId } from "@/lib/config";
import { parseHistory, type ImportItem } from "@/lib/netflix";
import { titleHref } from "@/components/title-card";

type Rows = Record<string, string>[];
const BATCH = 15;

export function ImportFlow({ me }: { me: UserId }) {
  const [rows, setRows] = useState<Rows | null>(null);
  const [profiles, setProfiles] = useState<string[]>([]);
  const [profile, setProfile] = useState<string | undefined>();
  const [items, setItems] = useState<ImportItem[]>([]);
  const [forUser, setForUser] = useState<UserId>(me);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function onFile(file: File) {
    setError(null);
    setResult(null);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: ({ data }) => {
        if (!data.length || !("Title" in data[0])) {
          setError("That doesn't look like a Netflix viewing history CSV.");
          return;
        }
        const parsed = parseHistory(data);
        setRows(data);
        setProfiles(parsed.profiles);
        const first = parsed.profiles[0];
        setProfile(first);
        setItems(first ? parseHistory(data, first).items : parsed.items);
      },
      error: () => setError("Couldn't read that file."),
    });
  }

  function pickProfile(p: string) {
    setProfile(p);
    if (rows) setItems(parseHistory(rows, p).items);
  }

  async function run() {
    const total = items.length;
    const acc: ImportResult = { matched: [], unmatched: [] };
    setProgress({ done: 0, total });
    for (let i = 0; i < total; i += BATCH) {
      try {
        const r = await importBatch(items.slice(i, i + BATCH), forUser);
        acc.matched.push(...r.matched);
        acc.unmatched.push(...r.unmatched);
      } catch {
        acc.unmatched.push(...items.slice(i, i + BATCH).map((x) => x.name));
      }
      setProgress({ done: Math.min(i + BATCH, total), total });
    }
    setResult(acc);
    setProgress(null);
  }

  const series = items.filter((i) => i.kind === "tv").length;

  return (
    <div className="space-y-5">
      <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface px-4 py-8 text-center hover:border-accent">
        <span className="font-medium">Choose CSV file</span>
        <span className="mt-1 text-xs text-muted">NetflixViewingHistory.csv or ViewingActivity.csv</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </label>
      {error && <p className="text-sm text-red-400">{error}</p>}

      {items.length > 0 && !result && (
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-4">
          {profiles.length > 1 && (
            <div className="space-y-2">
              <p className="text-sm text-muted">Netflix profile</p>
              <div className="flex flex-wrap gap-2">
                {profiles.map((p) => (
                  <button key={p} onClick={() => pickProfile(p)} className={`rounded-full px-3 py-1.5 text-sm ${profile === p ? "bg-accent text-accent-ink" : "bg-surface-2"}`}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-2">
            <p className="text-sm text-muted">Import into</p>
            <div className="flex gap-2">
              {HOUSEHOLD.map((u) => (
                <button key={u.id} onClick={() => setForUser(u.id)} className={`rounded-full px-4 py-1.5 text-sm ${forUser === u.id ? "bg-accent text-accent-ink" : "bg-surface-2"}`}>
                  {u.name}
                </button>
              ))}
            </div>
          </div>
          <p className="text-sm">
            Found <strong>{items.length}</strong> titles: {series} series, {items.length - series} movies or unclear.
          </p>
          <ul className="max-h-48 overflow-y-auto rounded-xl bg-surface-2 p-3 text-xs text-muted">
            {items.slice(0, 200).map((i) => (
              <li key={i.key} className="truncate">
                {i.name} {i.kind === "tv" ? `· ${i.plays} ep` : ""} {i.lastWatched ? `· ${i.lastWatched}` : ""}
              </li>
            ))}
          </ul>
          {progress ? (
            <div className="space-y-1">
              <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full bg-accent transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
              <p className="text-xs text-muted">
                Matching {progress.done} / {progress.total}…
              </p>
            </div>
          ) : (
            <button onClick={run} className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink">
              Import as watched
            </button>
          )}
        </div>
      )}

      {result && (
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-4">
          <p>
            Imported <strong>{result.matched.length}</strong> titles.
            {result.unmatched.length > 0 && ` ${result.unmatched.length} couldn't be matched.`}
          </p>
          <Link href="/rate" className="inline-block rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink">
            Rate them now →
          </Link>
          {result.unmatched.length > 0 && (
            <details className="text-sm text-muted">
              <summary className="cursor-pointer">Not matched (add these by search)</summary>
              <ul className="mt-2 space-y-0.5 text-xs">
                {result.unmatched.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </details>
          )}
          <details className="text-sm text-muted">
            <summary className="cursor-pointer">Matched</summary>
            <ul className="mt-2 space-y-0.5 text-xs">
              {result.matched.map((m) => (
                <li key={m.id}>
                  {m.name} →{" "}
                  <Link href={titleHref(m.id)} className="text-text underline underline-offset-2">
                    {m.title} {m.year ? `(${m.year})` : ""}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}
