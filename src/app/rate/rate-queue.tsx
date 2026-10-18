"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { rate, setStatus } from "@/app/actions";
import type { Rating } from "@/db/schema";
import { Poster } from "@/components/poster";

type Item = { id: string; title: string; year: number | null; mediaType: "movie" | "tv"; posterPath: string | null };

const BUTTONS: { value: Rating; emoji: string; label: string }[] = [
  { value: 1, emoji: "👎", label: "Nope" },
  { value: 2, emoji: "😐", label: "OK" },
  { value: 3, emoji: "👍", label: "Liked" },
  { value: 4, emoji: "❤️", label: "Loved" },
];

export function RateQueue({ items: initial }: { items: Item[] }) {
  // Snapshot: each rating refreshes the page, which would shift the list under us.
  const [items] = useState(initial);
  const [index, setIndex] = useState(0);
  const [, start] = useTransition();
  const item = items[index];

  if (!item) {
    return (
      <div className="rounded-2xl border border-dashed border-line p-8 text-center">
        <p className="font-medium">All caught up</p>
        <p className="mt-1 text-sm text-muted">Mark more things as watched, or import your Netflix history.</p>
        <Link href="/import" className="mt-4 inline-block text-sm text-accent">
          Import Netflix history →
        </Link>
      </div>
    );
  }

  const next = (fn: () => Promise<void>) => {
    start(fn);
    setIndex((i) => i + 1);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        {index + 1} of {items.length}
      </p>
      <div className="mx-auto w-56">
        <Poster path={item.posterPath} title={item.title} size="w500" className="shadow-2xl" />
      </div>
      <div className="text-center">
        <p className="text-lg font-semibold">{item.title}</p>
        <p className="text-sm text-muted">
          {item.mediaType === "tv" ? "Series" : "Movie"}
          {item.year ? ` · ${item.year}` : ""}
        </p>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {BUTTONS.map((b) => (
          <button
            key={b.value}
            onClick={() => next(() => rate(item.id, b.value))}
            className="flex flex-col items-center gap-1 rounded-xl bg-surface-2 py-3 text-xs hover:bg-line active:scale-95"
          >
            <span className="text-2xl">{b.emoji}</span>
            {b.label}
          </button>
        ))}
      </div>
      <div className="flex justify-center gap-6 text-sm text-muted">
        <button onClick={() => setIndex((i) => i + 1)}>Skip</button>
        <button onClick={() => next(() => setStatus(item.id, "dropped"))}>Didn&apos;t finish</button>
      </div>
    </div>
  );
}
