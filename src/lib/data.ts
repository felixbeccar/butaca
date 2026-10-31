import "server-only";
import { and, eq, inArray, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { entries, settings, titles, users, type Entry, type Provider, type Status, type Title } from "@/db/schema";
import { HOUSEHOLD } from "./config";
import { getDetails, getProviders, listRegionProviders, type MediaType, type TitleDetails } from "./tmdb";
import { isMyService, titleProviders } from "./services";

const DAY = 24 * 60 * 60 * 1000;
const DETAILS_TTL = 30 * DAY;
const PROVIDERS_TTL = 3 * DAY;
// Titles we're waiting on are checked more often.
const WAITING_TTL = 1 * DAY;

export function titleKey(mediaType: MediaType, tmdbId: number) {
  return `${mediaType}:${tmdbId}`;
}

export function parseTitleKey(id: string): { mediaType: MediaType; tmdbId: number } | null {
  const m = id.match(/^(movie|tv):(\d+)$/);
  return m ? { mediaType: m[1] as MediaType, tmdbId: Number(m[2]) } : null;
}

function rowFromDetails(d: TitleDetails, now: Date) {
  return {
    id: titleKey(d.mediaType, d.tmdbId),
    tmdbId: d.tmdbId,
    mediaType: d.mediaType,
    title: d.title,
    originalTitle: d.originalTitle,
    year: d.year,
    posterPath: d.posterPath,
    backdropPath: d.backdropPath,
    overview: d.overview,
    genres: d.genres,
    runtime: d.runtime,
    seasons: d.seasons,
    voteAverage: d.voteAverage,
    providers: d.providers,
    providersLink: d.providersLink,
    detailsUpdatedAt: now,
    providersUpdatedAt: now,
  };
}

// Returns a cached title, fetching from TMDB when missing or stale.
function onOurServices(t: Pick<Title, "providers" | "manualProviders" | "hiddenProviderIds">, myIds: number[] | null) {
  return titleProviders(t).some((p) => isMyService(p, myIds));
}

// availableSince for a title after its providers change: set when it moves
// onto our services, cleared when it leaves, untouched otherwise.
function nextAvailableSince(before: Title | undefined, providers: Provider[], myIds: number[] | null): Date | null {
  if (!before) return null; // brand new title: nothing was waiting on it
  const was = onOurServices(before, myIds);
  const now = onOurServices({ ...before, providers }, myIds);
  if (!now) return null;
  return was ? before.availableSince : new Date();
}

export async function ensureTitle(mediaType: MediaType, tmdbId: number): Promise<Title> {
  const id = titleKey(mediaType, tmdbId);
  const existing = await db.query.titles.findFirst({ where: eq(titles.id, id) });
  const now = new Date();
  const fresh =
    existing?.detailsUpdatedAt &&
    now.getTime() - existing.detailsUpdatedAt.getTime() < DETAILS_TTL &&
    existing.providersUpdatedAt &&
    now.getTime() - existing.providersUpdatedAt.getTime() < PROVIDERS_TTL;
  if (existing && fresh) return existing;

  try {
    const details = rowFromDetails(await getDetails(mediaType, tmdbId), now);
    const row = { ...details, availableSince: nextAvailableSince(existing, details.providers, await getMyServiceIds()) };
    await db.insert(titles).values(row).onConflictDoUpdate({ target: titles.id, set: row });
    return {
      ...row,
      manualProviders: existing?.manualProviders ?? null,
      hiddenProviderIds: existing?.hiddenProviderIds ?? null,
      links: existing?.links ?? null,
      linksUpdatedAt: existing?.linksUpdatedAt ?? null,
    };
  } catch (err) {
    if (existing) return existing; // serve stale rather than fail
    throw err;
  }
}

// Refreshes availability for titles whose provider data is stale. Bounded so
// list pages stay fast; anything left over is refreshed on later visits.
export async function refreshStaleProviders(rows: Title[], max = 12): Promise<Title[]> {
  const now = Date.now();
  const myIds = await getMyServiceIds();
  const ttl = (t: Title) => (onOurServices(t, myIds) ? PROVIDERS_TTL : WAITING_TTL);
  const stale = rows
    .filter((t) => !t.providersUpdatedAt || now - t.providersUpdatedAt.getTime() > ttl(t))
    .slice(0, max);
  if (stale.length === 0) return rows;

  const updated = new Map<string, Title>();
  await Promise.all(
    stale.map(async (t) => {
      try {
        const { providers, link } = await getProviders(t.mediaType, t.tmdbId);
        const providersUpdatedAt = new Date();
        const availableSince = nextAvailableSince(t, providers, myIds);
        await db
          .update(titles)
          .set({ providers, providersLink: link, providersUpdatedAt, availableSince })
          .where(eq(titles.id, t.id));
        updated.set(t.id, { ...t, providers, providersLink: link, providersUpdatedAt, availableSince });
      } catch {
        // keep stale data
      }
    }),
  );
  return rows.map((t) => updated.get(t.id) ?? t);
}

export async function ensureUsers() {
  await db
    .insert(users)
    .values(HOUSEHOLD.map((u) => ({ id: u.id, name: u.name })))
    .onConflictDoNothing();
}

export type EntryWithTitle = Entry & { title: Title };

export async function listEntries(
  userIds: string[],
  statuses: Status[],
): Promise<EntryWithTitle[]> {
  const rows = await db
    .select()
    .from(entries)
    .innerJoin(titles, eq(entries.titleId, titles.id))
    .where(and(inArray(entries.userId, userIds), inArray(entries.status, statuses)))
    .orderBy(desc(entries.updatedAt));
  return rows.map((r) => ({ ...r.entries, title: r.titles }));
}

export async function entriesForTitle(titleId: string) {
  return db.select().from(entries).where(eq(entries.titleId, titleId));
}

export async function entriesForTitles(titleIds: string[]) {
  if (titleIds.length === 0) return [];
  return db.select().from(entries).where(inArray(entries.titleId, titleIds));
}

export type EntryPatch = Partial<Pick<Entry, "status" | "rating" | "note" | "recommendedBy" | "watchedAt">> & {
  source?: string;
};

export async function upsertEntry(userId: string, titleId: string, patch: EntryPatch) {
  const now = new Date();
  const existing = await db.query.entries.findFirst({
    where: and(eq(entries.userId, userId), eq(entries.titleId, titleId)),
  });
  if (!existing) {
    await db.insert(entries).values({
      userId,
      titleId,
      status: patch.status ?? "watchlist",
      rating: patch.rating ?? null,
      note: patch.note ?? null,
      recommendedBy: patch.recommendedBy ?? null,
      source: patch.source ?? "manual",
      watchedAt: patch.watchedAt ?? (patch.status === "watched" ? now : null),
      updatedAt: now,
    });
    return;
  }
  const set: Partial<Entry> = { ...patch, updatedAt: now };
  delete (set as EntryPatch).source;
  if (patch.status === "watched" && !existing.watchedAt && !patch.watchedAt) set.watchedAt = now;
  await db
    .update(entries)
    .set(set)
    .where(and(eq(entries.userId, userId), eq(entries.titleId, titleId)));
}

export async function deleteEntry(userId: string, titleId: string) {
  await db.delete(entries).where(and(eq(entries.userId, userId), eq(entries.titleId, titleId)));
}

export async function unratedWatched(userId: string, limit = 30) {
  const rows = await db
    .select()
    .from(entries)
    .innerJoin(titles, eq(entries.titleId, titles.id))
    .where(and(eq(entries.userId, userId), eq(entries.status, "watched"), sql`${entries.rating} is null`))
    .orderBy(desc(entries.watchedAt))
    .limit(limit);
  return rows.map((r) => ({ ...r.entries, title: r.titles }));
}

export async function countUnrated(userId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(entries)
    .where(and(eq(entries.userId, userId), eq(entries.status, "watched"), sql`${entries.rating} is null`));
  return row?.n ?? 0;
}

// --- settings ---

export async function getSetting<T>(key: string): Promise<T | null> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, key) });
  return (row?.value as T) ?? null;
}

export async function setSetting(key: string, value: unknown) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function getMyServiceIds() {
  return getSetting<number[]>("services");
}

// --- forwarding addresses (stored comma separated on the user row) ---

export async function getUserEmails(userId: string): Promise<string[]> {
  const row = await db.query.users.findFirst({ where: eq(users.id, userId) });
  return (row?.email ?? "").split(",").map((a) => a.trim()).filter(Boolean);
}

export async function setUserEmails(userId: string, emails: string[]) {
  await db.update(users).set({ email: emails.join(",") || null }).where(eq(users.id, userId));
}

// Our streaming services as provider records (region list cached for a week).
export async function getMyServices(): Promise<Provider[]> {
  type Cached = { at: number; list: Provider[] };
  let cached = await getSetting<Cached>("regionProviders");
  if (!cached || Date.now() - cached.at > 7 * DAY) {
    const list = await listRegionProviders().catch(() => cached?.list ?? []);
    cached = { at: Date.now(), list };
    if (list.length) await setSetting("regionProviders", cached);
  }
  const myIds = await getMyServiceIds();
  return cached.list.filter((p) => isMyService(p, myIds));
}

// Re-fetches availability now instead of waiting for the cache to expire.
export async function refreshProviders(titleId: string) {
  const key = parseTitleKey(titleId);
  if (!key) return;
  const [{ providers, link }, existing, myIds] = await Promise.all([
    getProviders(key.mediaType, key.tmdbId),
    db.query.titles.findFirst({ where: eq(titles.id, titleId) }),
    getMyServiceIds(),
  ]);
  await db
    .update(titles)
    .set({
      providers,
      providersLink: link,
      providersUpdatedAt: new Date(),
      linksUpdatedAt: null,
      availableSince: nextAvailableSince(existing, providers, myIds),
    })
    .where(eq(titles.id, titleId));
}

// Flips whether a title counts as available on one of our services,
// overriding TMDB in either direction.
export async function toggleTitleService(titleId: string, provider: Provider) {
  const row = await db.query.titles.findFirst({ where: eq(titles.id, titleId) });
  if (!row) return;
  let manual = row.manualProviders ?? [];
  let hidden = row.hiddenProviderIds ?? [];
  const inTmdb = (row.providers ?? []).some((p) => p.id === provider.id);

  if (manual.some((p) => p.id === provider.id)) manual = manual.filter((p) => p.id !== provider.id);
  else if (hidden.includes(provider.id)) hidden = hidden.filter((id) => id !== provider.id);
  else if (inTmdb) hidden = [...hidden, provider.id];
  else manual = [...manual, provider];

  await db
    .update(titles)
    .set({ manualProviders: manual.length ? manual : null, hiddenProviderIds: hidden.length ? hidden : null })
    .where(eq(titles.id, titleId));
}
