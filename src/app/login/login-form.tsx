"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-8 space-y-4">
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
