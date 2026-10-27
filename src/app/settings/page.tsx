import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions";
import { getUserId } from "@/lib/auth";
import { REGION, userName } from "@/lib/config";
import { getMyServiceIds } from "@/lib/data";
import { isMyService } from "@/lib/services";
import { listRegionProviders } from "@/lib/tmdb";
import { Forwarding } from "./forwarding";
import { ServicesForm } from "./services-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-surface" />}>
        <Account />
      </Suspense>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Forward to add</h2>
        <Suspense fallback={<div className="h-32 animate-pulse rounded-2xl bg-surface" />}>
          <Forwarding />
        </Suspense>
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">TV</h2>
        <div className="space-y-2 rounded-2xl border border-line bg-surface p-4 text-sm">
          <p>
            Install on Google TV with the Downloader app: <span className="font-mono text-accent">butaca.felixventures.ai/tv.apk</span>
          </p>
          <p className="text-muted">
            The TV shows a QR code the first time. Scan it, or open{" "}
            <Link href="/pair" className="text-text underline underline-offset-2">Connect a TV</Link> and type the code.
          </p>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Import</h2>
        <Link href="/import" className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 hover:border-accent">
          <span>Netflix viewing history</span>
          <span className="text-muted">→</span>
        </Link>
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Our services ({REGION})</h2>
        <p className="text-sm text-muted">Shared by both of you. Used to decide what you can watch tonight.</p>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface" />}>
          <Services />
        </Suspense>
      </section>
    </div>
  );
}

async function Account() {
  const me = await getUserId();
  return (
    <section className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3">
      <span>
        Signed in as <strong>{userName(me)}</strong>
      </span>
      <form action={logout}>
        <button className="text-sm text-muted hover:text-text">Switch / sign out</button>
      </form>
    </section>
  );
}

async function Services() {
  await getUserId();
  const [providers, myIds] = await Promise.all([listRegionProviders().catch(() => []), getMyServiceIds()]);
  if (providers.length === 0) return <p className="text-sm text-red-400">Couldn&apos;t load providers from TMDB.</p>;
  const selected = providers.filter((p) => isMyService(p, myIds)).map((p) => p.id);
  return <ServicesForm providers={providers} selected={selected} />;
}
