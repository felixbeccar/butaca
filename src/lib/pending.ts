import "server-only";
import { and, asc, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { pendingTitles, type PendingTitle } from "@/db/schema";
import { ensureTitle, entriesForTitle, upsertEntry } from "./data";
import { matchTitle } from "./match";

const RETRY_EVERY = 24 * 60 * 60 * 1000;

export async function addPending(p: {
  name: string;
  year?: number | null;
  kind?: "movie" | "tv" | "unknown";
  userIds: string[];
  recommendedBy?: string | null;
  note?: string | null;
}) {
  const existing = await db.query.pendingTitles.findFirst({ where: eq(pendingTitles.name, p.name) });
  if (existing) {
    const userIds = [...new Set([...existing.userIds, ...p.userIds])];
    await db.update(pendingTitles).set({ userIds }).where(eq(pendingTitles.id, existing.id));
    return;
  }
  await db.insert(pendingTitles).values({
    name: p.name,
    year: p.year ?? null,
    kind: p.kind ?? "unknown",
    userIds: p.userIds,
    recommendedBy: p.recommendedBy ?? null,
    note: p.note ?? null,
    lastTriedAt: new Date(),
  });
}

export async function listPending(): Promise<PendingTitle[]> {
  return db.select().from(pendingTitles).orderBy(asc(pendingTitles.createdAt));
}

export async function removePending(id: number) {
  await db.delete(pendingTitles).where(eq(pendingTitles.id, id));
}

export type Resolved = { name: string; titleId: string; title: string };

// Tries again to match titles we couldn't find, at most once a day each.
export async function retryPending(limit = 5): Promise<Resolved[]> {
  const due = await db
    .select()
    .from(pendingTitles)
    .where(or(isNull(pendingTitles.lastTriedAt), lt(pendingTitles.lastTriedAt, new Date(Date.now() - RETRY_EVERY))))
    .orderBy(asc(pendingTitles.lastTriedAt))
    .limit(limit);

  const resolved: Resolved[] = [];
  for (const p of due) {
    await db.update(pendingTitles).set({ lastTriedAt: new Date() }).where(eq(pendingTitles.id, p.id));
    const hit = await matchTitle(p.name, p.kind, p.year ?? undefined).catch(() => null);
    if (!hit) continue;
    const title = await ensureTitle(hit.mediaType, hit.tmdbId);
    const existing = await entriesForTitle(title.id);
    for (const u of p.userIds) {
      if (existing.some((e) => e.userId === u)) continue;
      await upsertEntry(u, title.id, { status: "watchlist", source: "email", recommendedBy: p.recommendedBy, note: p.note });
    }
    await db.delete(pendingTitles).where(and(eq(pendingTitles.id, p.id)));
    resolved.push({ name: p.name, titleId: title.id, title: title.title });
  }
  return resolved;
}
