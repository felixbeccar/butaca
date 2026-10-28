"use client";

import { useTransition } from "react";
import { refreshAvailability, toggleServiceForTitle } from "@/app/actions";
import type { Provider } from "@/db/schema";
import { serviceStyle } from "@/lib/services";

export function AvailabilityFix({
  titleId,
  services,
  manualIds,
  open,
}: {
  titleId: string;
  services: Provider[];
  manualIds: number[];
  open: boolean;
}) {
  const [pending, start] = useTransition();

  return (
    <details open={open} className="group text-sm">
      <summary className="cursor-pointer list-none text-xs text-muted underline underline-offset-2">
        {open ? "Is it on one of your services?" : "Availability wrong?"}
      </summary>
      <div className="mt-3 space-y-3 rounded-xl border border-line bg-surface p-3">
        <button
          disabled={pending}
          onClick={() => start(() => refreshAvailability(titleId))}
          className="rounded-full bg-surface-2 px-3 py-1.5 text-xs hover:bg-line disabled:opacity-50"
        >
          {pending ? "Checking…" : "↻ Check again"}
        </button>
        <div className="space-y-1.5">
          <p className="text-xs text-muted">Or mark where it is (new releases often show up late):</p>
          <div className="flex flex-wrap gap-2">
            {services.map((s) => {
              const on = manualIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  disabled={pending}
                  onClick={() => start(() => toggleServiceForTitle(titleId, s.id))}
                  className={`rounded-full border px-3 py-1.5 text-xs transition disabled:opacity-50 ${
                    on ? "border-accent bg-accent/15 text-accent" : "border-line text-text hover:border-accent"
                  }`}
                >
                  {on ? "✓ " : ""}
                  {serviceStyle(s.name).label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </details>
  );
}
