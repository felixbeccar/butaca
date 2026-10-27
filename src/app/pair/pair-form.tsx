"use client";

import { useActionState } from "react";
import { approveTv } from "@/app/actions";

export function PairForm({ code }: { code: string }) {
  const [result, action, pending] = useActionState(approveTv, null);

  if (result === "ok") {
    return (
      <div className="rounded-2xl border border-accent/40 bg-accent/10 p-6 text-center">
        <p className="text-lg font-semibold">TV connected</p>
        <p className="mt-1 text-sm text-muted">It will open Butaca in a few seconds.</p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-muted">Check the code matches the one on the TV, then connect.</p>
      <input
        name="code"
        defaultValue={code}
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={7}
        placeholder="ABC123"
        className="w-full rounded-xl border border-line bg-surface px-4 py-4 text-center font-mono text-3xl tracking-[0.3em] uppercase outline-none focus:border-accent"
      />
      {result && <p className="text-sm text-red-400">{result}</p>}
      <button disabled={pending} className="w-full rounded-xl bg-accent py-3 font-semibold text-accent-ink disabled:opacity-60">
        {pending ? "Connecting…" : "Connect this TV"}
      </button>
    </form>
  );
}
