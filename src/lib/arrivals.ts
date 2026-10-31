import "server-only";
import { Resend } from "resend";
import { isRecentArrival } from "./arrival-window";
import { HOUSEHOLD } from "./config";
import { getMyServiceIds, getSetting, getUserEmails, listEntries, refreshStaleProviders, setSetting, type EntryWithTitle } from "./data";
import { retryPending, type Resolved } from "./pending";
import { splitProviders, titleProviders } from "./services";

// Titles on our lists that recently moved onto one of our services after we
// added them.
export function recentArrivals(entries: EntryWithTitle[]) {
  return entries.filter((e) => isRecentArrival(e.title.availableSince, e.addedAt.getTime()));
}

export type DailyReport = { checked: number; arrived: { title: string; services: string[] }[]; resolved: Resolved[]; emailed: boolean };

// Run once a day by Vercel Cron: re-check everything we're waiting on, retry
// unmatched recommendations, and email both of us if anything turned up.
export async function runDailyCheck(): Promise<DailyReport> {
  const userIds = HOUSEHOLD.map((u) => u.id);
  const myIds = await getMyServiceIds();
  const listed = await listEntries(userIds, ["watchlist", "watching"]);

  const byId = new Map(listed.map((e) => [e.titleId, e.title]));
  const waiting = [...byId.values()].filter((t) => splitProviders(titleProviders(t), myIds).mine.length === 0);
  await refreshStaleProviders(waiting, 60);
  const resolved = await retryPending(20);

  const lastRun = (await getSetting<number>("arrivals:lastNotified")) ?? 0;
  const fresh = await listEntries(userIds, ["watchlist", "watching"]);
  const seen = new Set<string>();
  const arrived = recentArrivals(fresh)
    .filter((e) => (e.title.availableSince?.getTime() ?? 0) > lastRun)
    .filter((e) => !seen.has(e.titleId) && seen.add(e.titleId))
    .map((e) => ({ title: e.title.title, services: splitProviders(titleProviders(e.title), myIds).mine.map((p) => p.name) }));

  let emailed = false;
  if (arrived.length || resolved.length) {
    emailed = await sendDigest(arrived, resolved);
  }
  await setSetting("arrivals:lastNotified", Date.now());
  return { checked: waiting.length, arrived, resolved, emailed };
}

async function sendDigest(arrived: DailyReport["arrived"], resolved: Resolved[]) {
  const from = process.env.INBOUND_ADDRESS;
  const key = process.env.RESEND_API_KEY;
  if (!from || !key) return false;
  const to = (await Promise.all(HOUSEHOLD.map((u) => getUserEmails(u.id)))).map((e) => e[0]).filter(Boolean);
  if (!to.length) return false;

  const lines: string[] = [];
  if (arrived.length) {
    lines.push("Now on your services:", ...arrived.map((a) => `• ${a.title}: ${a.services.join(", ")}`));
  }
  if (resolved.length) {
    if (lines.length) lines.push("");
    lines.push("Found and added to your list:", ...resolved.map((r) => `• ${r.title}`));
  }
  if (process.env.APP_URL) lines.push("", process.env.APP_URL);

  const subject = arrived.length === 1 ? `Now available: ${arrived[0].title}` : arrived.length ? `${arrived.length} titles you were waiting for are now available` : "Butaca found titles you were waiting for";
  const { error } = await new Resend(key).emails.send({ from: `Butaca <${from}>`, to, subject, text: lines.join("\n") });
  if (error) console.error("digest email failed", error);
  return !error;
}
