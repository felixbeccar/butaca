"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { STATUSES, type Rating, type Status } from "@/db/schema";
import { checkPassword, getUserId, SESSION_COOKIE, sessionValue } from "@/lib/auth";
import { HOME } from "@/lib/config";
import { deleteEntry, ensureTitle, ensureUsers, entriesForTitle, getMyServices, parseTitleKey, refreshProviders, setSetting, setUserEmails, toggleTitleService, upsertEntry } from "@/lib/data";
import { matchTitle } from "@/lib/match";
import type { ImportItem } from "@/lib/netflix";
import { generateRecs } from "@/lib/recs";
import { approvePairing, normalizeCode } from "@/lib/pairing";
import { removePending } from "@/lib/pending";

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  const password = String(form.get("password") ?? "");
  if (!checkPassword(password)) return "Wrong password";
  await ensureUsers();
  (await cookies()).set(SESSION_COOKIE, sessionValue(HOME.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

async function resolveTitle(titleId: string) {
  const key = parseTitleKey(titleId);
  if (!key) throw new Error("Bad title id");
  await ensureTitle(key.mediaType, key.tmdbId);
}

export async function setStatus(titleId: string, status: Status) {
  if (!STATUSES.includes(status)) throw new Error("Bad status");
  const me = await getUserId();
  await resolveTitle(titleId);
  await upsertEntry(me, titleId, { status });
  refresh();
}

export async function rate(titleId: string, rating: Rating) {
  await resolveTitle(titleId);
  await upsertEntry(await getUserId(), titleId, { status: "watched", rating });
  refresh();
}

export async function clearRating(titleId: string) {
  await upsertEntry(await getUserId(), titleId, { rating: null });
  refresh();
}

export async function removeEntry(titleId: string) {
  await deleteEntry(await getUserId(), titleId);
  refresh();
}

export async function saveNote(titleId: string, note: string, recommendedBy: string) {
  await resolveTitle(titleId);
  await upsertEntry(await getUserId(), titleId, {
    note: note.trim() || null,
    recommendedBy: recommendedBy.trim() || null,
  });
  refresh();
}

export async function saveServices(ids: number[]) {
  await getUserId();
  await setSetting("services", ids.filter((n) => Number.isInteger(n)));
  refresh();
}

export type ImportResult = {
  matched: { name: string; title: string; year: number | null; id: string }[];
  unmatched: string[];
};

// Called in small batches from the client so each request stays short.
export async function importBatch(items: ImportItem[]): Promise<ImportResult> {
  const forUser = await getUserId();
  const result: ImportResult = { matched: [], unmatched: [] };

  await Promise.all(
    items.slice(0, 25).map(async (item) => {
      try {
        const hit = await matchTitle(item.name, item.kind);
        if (!hit) return result.unmatched.push(item.name);
        const title = await ensureTitle(hit.mediaType, hit.tmdbId);
        const existing = (await entriesForTitle(title.id)).find((e) => e.userId === forUser);
        if (!existing || existing.status === "watchlist") {
          await upsertEntry(forUser, title.id, {
            status: "watched",
            source: "netflix",
            watchedAt: item.lastWatched ? new Date(item.lastWatched) : null,
          });
        }
        result.matched.push({ name: item.name, title: title.title, year: title.year, id: title.id });
      } catch {
        result.unmatched.push(item.name);
      }
    }),
  );
  return result;
}

export async function generateRecommendations(
  _prev: string | null,
  form: FormData,
): Promise<string | null> {
  await getUserId();
  const mood = String(form.get("mood") ?? "").slice(0, 300);
  try {
    await generateRecs(mood);
  } catch (err) {
    console.error("recommendations failed", err);
    return err instanceof Error && err.message.startsWith("No candidates")
      ? err.message
      : "Couldn't generate recommendations. Try again in a minute.";
  }
  refresh();
  return null;
}

export async function saveForwardingAddresses(_prev: string | null, form: FormData): Promise<string | null> {
  const me = await getUserId();
  const addrs = String(form.get("emails") ?? "")
    .split(/[\s,;]+/)
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  if (addrs.some((a) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a))) return "One of those doesn't look like an email address";
  await setUserEmails(me, addrs);
  refresh();
  return "Saved";
}

export async function approveTv(_prev: string | null, form: FormData): Promise<string | null> {
  const me = await getUserId();
  const code = normalizeCode(String(form.get("code") ?? ""));
  if (code.length !== 6) return "Enter the 6-character code shown on the TV";
  return (await approvePairing(code, me)) ? "ok" : "That code has expired. Restart the app on the TV for a new one.";
}

export async function refreshAvailability(titleId: string) {
  await getUserId();
  await resolveTitle(titleId);
  await refreshProviders(titleId);
  refresh();
}

// "It's on Netflix" / "it isn't": correct availability by hand when TMDB is wrong.
export async function toggleServiceForTitle(titleId: string, providerId: number) {
  await getUserId();
  await resolveTitle(titleId);
  const provider = (await getMyServices()).find((p) => p.id === providerId);
  if (provider) await toggleTitleService(titleId, provider);
  refresh();
}

export async function dropPending(id: number) {
  await getUserId();
  await removePending(id);
  refresh();
}
