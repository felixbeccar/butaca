"use client";

import { useTransition } from "react";
import { dropPending } from "@/app/actions";

export function PendingList({ items }: { items: { id: number; name: string; by: string | null }[] }) {
  const [pending, start] = useTransition();
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((i) => (
        <li key={i.id} className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-3 pr-1 text-sm">
          <span>
            {i.name}
            {i.by && <span className="text-muted"> · {i.by}</span>}
          </span>
          <button
            disabled={pending}
            onClick={() => start(() => dropPending(i.id))}
            aria-label={`Stop looking for ${i.name}`}
            className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-line hover:text-text"
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}
