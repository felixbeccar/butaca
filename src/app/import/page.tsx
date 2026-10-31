import { Suspense } from "react";
import type { Metadata } from "next";
import { getUserId } from "@/lib/auth";
import { ImportFlow } from "./import-flow";

export const metadata: Metadata = { title: "Import Netflix history" };

export default function ImportPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Import Netflix history</h1>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>
            In a browser (not the app), open{" "}
            <a href="https://www.netflix.com/viewingactivity" target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
              netflix.com/viewingactivity
            </a>{" "}
            and pick your profile.
          </li>
          <li>Scroll to the bottom and tap <strong className="text-text">Download all</strong>. You get a CSV.</li>
          <li>Upload it below. Repeat for each Netflix profile; it all goes into our shared history.</li>
        </ol>
        <p className="mt-2 text-xs text-muted">The full data download (ViewingActivity.csv) also works; you&apos;ll pick the profile.</p>
      </div>
      <Suspense fallback={null}>
        <Flow />
      </Suspense>
    </div>
  );
}

async function Flow() {
  await getUserId();
  return <ImportFlow />;
}
