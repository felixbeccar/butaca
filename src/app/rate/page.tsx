import { Suspense } from "react";
import type { Metadata } from "next";
import { getUserId } from "@/lib/auth";
import { unratedWatched } from "@/lib/data";
import { RateQueue } from "./rate-queue";

export const metadata: Metadata = { title: "Rate" };

export default function RatePage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Rate what you&apos;ve seen</h1>
        <p className="mt-1 text-sm text-muted">Quick taps. This is what the recommendations learn from.</p>
      </div>
      <Suspense fallback={<div className="aspect-[2/3] animate-pulse rounded-2xl bg-surface" />}>
        <Queue />
      </Suspense>
    </div>
  );
}

async function Queue() {
  const me = await getUserId();
  const items = await unratedWatched(me, 40);
  return (
    <RateQueue
      items={items.map((e) => ({
        id: e.titleId,
        title: e.title.title,
        year: e.title.year,
        mediaType: e.title.mediaType,
        posterPath: e.title.posterPath,
      }))}
    />
  );
}
