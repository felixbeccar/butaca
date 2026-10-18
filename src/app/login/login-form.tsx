"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";
import { HOUSEHOLD } from "@/lib/config";

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-8 space-y-4">
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-2 text-sm text-muted">Who&apos;s watching?</legend>
        {HOUSEHOLD.map((u, i) => (
          <label key={u.id} className="cursor-pointer">
            <input type="radio" name="user" value={u.id} defaultChecked={i === 0} className="peer sr-only" />
            <span className="block rounded-xl border border-line bg-surface py-4 text-center font-medium transition peer-checked:border-accent peer-checked:text-accent">
              {u.name}
            </span>
          </label>
        ))}
      </fieldset>
      <input
        type="password"
        name="password"
        placeholder="Household password"
        autoComplete="current-password"
        className="w-full rounded-xl border border-line bg-surface px-4 py-3 outline-none focus:border-accent"
      />
      {error && <p className="text-sm text-red-400">{error}</p>}
      <button disabled={pending} className="w-full rounded-xl bg-accent py-3 font-semibold text-accent-ink disabled:opacity-60">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
