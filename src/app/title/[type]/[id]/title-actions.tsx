"use client";

import { useOptimistic, useState, useTransition } from "react";
import { clearRating, rate, removeEntry, saveNote, setStatus } from "@/app/actions";
import type { Rating, Status } from "@/db/schema";

const STATUS_BUTTONS: { value: Status; label: string }[] = [
  { value: "watchlist", label: "Want to watch" },
  { value: "watching", label: "Watching" },
  { value: "watched", label: "Watched" },
];

const RATING_BUTTONS: { value: Rating; emoji: string; label: string }[] = [
  { value: 1, emoji: "👎", label: "Nope" },
  { value: 2, emoji: "😐", label: "OK" },
  { value: 3, emoji: "👍", label: "Liked" },
  { value: 4, emoji: "❤️", label: "Loved" },
];

export function TitleActions(props: {
  titleId: string;
  status: Status | null;
  rating: Rating | null;
  note: string;
  recommendedBy: string;
  partnerName: string;
}) {
  const { titleId, partnerName } = props;
  const [pending, start] = useTransition();
  const [together, setTogether] = useState(true);
  const [state, setOptimistic] = useOptimistic({ status: props.status, rating: props.rating });
  const [showNote, setShowNote] = useState(!!(props.note || props.recommendedBy));

  const run = (next: Partial<typeof state>, fn: () => Promise<void>) =>
    start(async () => {
      setOptimistic({ ...state, ...next });
      await fn();
    });

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap gap-2">
        {STATUS_BUTTONS.map((b) => (
          <button
            key={b.value}
            onClick={() => run({ status: b.value }, () => setStatus(titleId, b.value, together))}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${
              state.status === b.value ? "bg-accent text-accent-ink" : "bg-surface-2 text-text hover:bg-line"
            }`}
          >
            {b.label}
          </button>
        ))}
        {state.status && (
          <button
            onClick={() => run({ status: null, rating: null }, () => removeEntry(titleId))}
            className="rounded-full px-3 py-2 text-sm text-muted hover:text-red-400"
          >
            Remove
          </button>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs text-muted">{state.status === "watched" ? "Your rating" : "Seen it? Rate it"}</p>
        <div className="grid grid-cols-4 gap-2">
          {RATING_BUTTONS.map((b) => {
            const active = state.rating === b.value;
            return (
              <button
                key={b.value}
                onClick={() =>
                  active
                    ? run({ rating: null }, () => clearRating(titleId))
                    : run({ status: "watched", rating: b.value }, () => rate(titleId, b.value, together))
                }
                className={`flex flex-col items-center gap-1 rounded-xl py-2.5 text-xs transition ${
                  active ? "bg-accent/20 ring-1 ring-accent" : "bg-surface-2 hover:bg-line"
                }`}
              >
                <span className="text-xl">{b.emoji}</span>
                {b.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={together} onChange={(e) => setTogether(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
          Together with {partnerName}
        </label>
        <div className="flex items-center gap-3">
          {pending && <span className="text-xs text-muted">Saving…</span>}
          {!showNote && (
            <button onClick={() => setShowNote(true)} className="text-sm text-muted underline underline-offset-2">
              Add note
            </button>
          )}
        </div>
      </div>

      {showNote && (
        <form
          action={(fd) => start(() => saveNote(titleId, String(fd.get("note") ?? ""), String(fd.get("by") ?? "")))}
          className="space-y-2 border-t border-line pt-4"
        >
          <input
            name="by"
            defaultValue={props.recommendedBy}
            placeholder="Recommended by (e.g. Juan, NYT, podcast)"
            className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <textarea
            name="note"
            defaultValue={props.note}
            rows={2}
            placeholder="Note"
            className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <button className="rounded-full bg-surface-2 px-4 py-1.5 text-sm hover:bg-line">Save note</button>
        </form>
      )}
    </section>
  );
}
