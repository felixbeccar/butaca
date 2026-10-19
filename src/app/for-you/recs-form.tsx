"use client";

import { useActionState } from "react";
import { generateRecommendations } from "@/app/actions";

const MOODS = ["Something light", "Under 2 hours", "A gripping series", "Make us laugh", "Something we'd never pick"];

export function RecsForm({ scope, lastMood, hasResults }: { scope: string; lastMood: string; hasResults: boolean }) {
  const [error, action, pending] = useActionState(generateRecommendations, null);

  return (
    <form action={action} className="space-y-3 rounded-2xl border border-line bg-surface p-4">
      <input type="hidden" name="scope" value={scope} />
      <input
        name="mood"
        defaultValue={lastMood}
        placeholder="In the mood for… (optional)"
        className="w-full rounded-xl border border-line bg-surface-2 px-4 py-3 outline-none focus:border-accent"
      />
      <div className="flex flex-wrap gap-1.5">
        {MOODS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={(e) => {
              const input = e.currentTarget.form?.elements.namedItem("mood") as HTMLInputElement | null;
              if (input) input.value = m;
            }}
            className="rounded-full bg-surface-2 px-3 py-1 text-xs text-muted hover:text-text"
          >
            {m}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink disabled:opacity-60">
          {pending ? "Thinking…" : hasResults ? "New recommendations" : "Get recommendations"}
        </button>
        {pending && <span className="text-xs text-muted">Checking what&apos;s on your services. Takes ~30 seconds.</span>}
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </form>
  );
}
