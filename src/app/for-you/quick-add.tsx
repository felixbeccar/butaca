"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { setStatus } from "@/app/actions";
import { titleHref } from "@/components/title-card";

export function QuickAdd({ titleId, together }: { titleId: string; together: boolean }) {
  const [pending, start] = useTransition();
  const [added, setAdded] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <Link href={titleHref(titleId)} className="rounded-full px-3 py-1.5 text-xs text-muted hover:text-text">
        Seen it?
      </Link>
      {added ? (
        <span className="rounded-full bg-surface-2 px-3 py-1.5 text-xs text-muted">On your list</span>
      ) : (
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              await setStatus(titleId, "watchlist", together);
              setAdded(true);
            })
          }
          className="rounded-full border border-accent/50 px-3 py-1.5 text-xs font-semibold text-accent disabled:opacity-50"
        >
          {pending ? "…" : "+ List"}
        </button>
      )}
    </div>
  );
}
