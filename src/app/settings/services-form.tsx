"use client";

import { useState, useTransition } from "react";
import { saveServices } from "@/app/actions";
import type { Provider } from "@/db/schema";
import { TMDB_IMG } from "@/lib/config";

export function ServicesForm({ providers, selected }: { providers: Provider[]; selected: number[] }) {
  const [ids, setIds] = useState(new Set(selected));
  const [showAll, setShowAll] = useState(false);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);

  const visible = showAll ? providers : providers.filter((p, i) => i < 16 || ids.has(p.id));
  const toggle = (id: number) => {
    setSaved(false);
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visible.map((p) => (
          <label key={p.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm ${ids.has(p.id) ? "border-accent bg-accent/10" : "border-line bg-surface"}`}>
            <input type="checkbox" checked={ids.has(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 accent-[var(--accent)]" />
            {p.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`${TMDB_IMG}/w92${p.logo}`} alt="" className="h-6 w-6 rounded" />
            ) : (
              <span className="h-6 w-6 rounded bg-surface-2" />
            )}
            {p.name}
          </label>
        ))}
      </div>
      <div className="flex items-center gap-4">
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              await saveServices([...ids]);
              setSaved(true);
            })
          }
          className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save"}
        </button>
        {saved && <span className="text-sm text-muted">Saved</span>}
        {!showAll && providers.length > visible.length && (
          <button onClick={() => setShowAll(true)} className="text-sm text-muted underline underline-offset-2">
            Show all {providers.length}
          </button>
        )}
      </div>
    </div>
  );
}
