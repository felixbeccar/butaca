"use client";

import { useActionState } from "react";
import { saveForwardingAddresses } from "@/app/actions";

export function ForwardingForm({ emails }: { emails: string }) {
  const [message, action, pending] = useActionState(saveForwardingAddresses, null);
  return (
    <form action={action} className="space-y-2">
      <label className="block text-xs text-muted" htmlFor="emails">
        Both of our email addresses (only mail from these is accepted)
      </label>
      <div className="flex gap-2">
        <input
          id="emails"
          name="emails"
          defaultValue={emails}
          placeholder="felix@gmail.com, ceci@gmail.com"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <button disabled={pending} className="rounded-full bg-surface-2 px-4 text-sm hover:bg-line disabled:opacity-60">
          Save
        </button>
      </div>
      {message && <p className={`text-xs ${message === "Saved" ? "text-muted" : "text-red-400"}`}>{message}</p>}
    </form>
  );
}
