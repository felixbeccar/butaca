import Link from "next/link";
import { getUserId } from "@/lib/auth";
import { userName } from "@/lib/config";
import { getUserEmails } from "@/lib/data";
import { recentInbound } from "@/lib/inbound";
import { titleHref } from "@/components/title-card";
import { ForwardingForm } from "./forwarding-form";

export async function Forwarding() {
  const me = await getUserId();
  const [emails, recent] = await Promise.all([getUserEmails(me), recentInbound(8)]);
  const address = process.env.INBOUND_ADDRESS;

  return (
    <div className="space-y-4 rounded-2xl border border-line bg-surface p-4">
      {address ? (
        <p className="text-sm">
          Forward recommendations, links or screenshots to{" "}
          <a href={`mailto:${address}`} className="font-semibold text-accent">
            {address}
          </a>
          . They land on both lists; put &quot;solo&quot; in the subject for just yours.
        </p>
      ) : (
        <p className="text-sm text-muted">Forwarding address not set up yet.</p>
      )}
      <ForwardingForm emails={emails.join(", ")} />
      {recent.length > 0 && (
        <div className="space-y-2 border-t border-line pt-3">
          <p className="text-xs uppercase tracking-wider text-muted">Recently forwarded</p>
          <ul className="space-y-2 text-sm">
            {recent.map((r) => (
              <li key={r.id} className="space-y-0.5">
                <p className="truncate">
                  <span className="text-muted">{r.userId ? userName(r.userId) : r.from}:</span> {r.subject || "(no subject)"}
                </p>
                <p className="text-xs text-muted">
                  {r.status === "ignored" && "Ignored: sender isn't one of your forwarding addresses."}
                  {r.status === "processing" && "Processing…"}
                  {r.status === "failed" && (r.result?.error ?? "Failed.")}
                  {r.status === "done" && r.result && (
                    <>
                      {r.result.added.map((a, i) => (
                        <span key={a.id}>
                          {i > 0 && ", "}
                          <Link href={titleHref(a.id)} className="text-text underline-offset-2 hover:underline">
                            {a.title}
                          </Link>
                        </span>
                      ))}
                      {r.result.added.length === 0 && "Nothing new added"}
                      {r.result.notFound.length > 0 && ` · not found: ${r.result.notFound.join(", ")}`}
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
