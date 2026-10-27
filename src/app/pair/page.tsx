import { Suspense } from "react";
import type { Metadata } from "next";
import { getUserId } from "@/lib/auth";
import { PairForm } from "./pair-form";

export const metadata: Metadata = { title: "Connect TV" };

export default function PairPage({ searchParams }: PageProps<"/pair">) {
  return (
    <div className="mx-auto max-w-sm space-y-6 pt-6">
      <h1 className="text-2xl font-semibold tracking-tight">Connect a TV</h1>
      <Suspense fallback={null}>
        <Pair searchParams={searchParams as Promise<{ code?: string }>} />
      </Suspense>
    </div>
  );
}

async function Pair({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const [, { code }] = await Promise.all([getUserId(), searchParams]);
  return <PairForm code={code ?? ""} />;
}
