import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { inboundEmails, users, type InboundResult } from "@/db/schema";
import { HOUSEHOLD, otherUser, type UserId } from "./config";
import { ensureTitle, entriesForTitle, getMyServiceIds, upsertEntry } from "./data";
import { extractTitles, type ExtractImage } from "./extract";
import { matchTitle } from "./match";
import { addPending } from "./pending";
import { splitProviders, titleProviders } from "./services";

export type InboundMessage = {
  id: string;
  from: string; // raw "Name <addr>" or bare address
  subject: string;
  text: string;
  images: ExtractImage[];
};

export function addressOf(from: string) {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim().toLowerCase();
}

// Each user lists the addresses they forward from (comma separated) in Settings.
export async function userForAddress(address: string): Promise<UserId | null> {
  const rows = await db.select().from(users);
  for (const u of rows) {
    const addrs = (u.email ?? "").split(",").map((a) => a.trim().toLowerCase()).filter(Boolean);
    if (addrs.includes(address) && HOUSEHOLD.some((h) => h.id === u.id)) return u.id as UserId;
  }
  return null;
}

// Strips the noise mail clients add when forwarding, keeping the useful part.
export function cleanText(text: string) {
  return text
    .split("\n")
    .filter((l) => !/^(>+\s*)?(sent from my|enviado desde mi)/i.test(l.trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Returns false when this email was already handled (webhook retry).
export async function claimInbound(id: string, from: string, subject: string) {
  const res = await db
    .insert(inboundEmails)
    .values({ id, from, subject, status: "processing" })
    .onConflictDoNothing()
    .returning({ id: inboundEmails.id });
  return res.length > 0;
}

export async function processInbound(msg: InboundMessage): Promise<{ userId: UserId | null; result: InboundResult | null }> {
  const userId = await userForAddress(addressOf(msg.from));
  if (!userId) {
    await db.update(inboundEmails).set({ status: "ignored" }).where(eq(inboundEmails.id, msg.id));
    return { userId: null, result: null };
  }

  const result: InboundResult = { added: [], alreadyHad: [], notFound: [] };
  try {
    const solo = /\b(solo|just me|only me)\b/i.test(msg.subject);
    const targets: UserId[] = solo ? [userId] : [userId, otherUser(userId).id];
    const context = [msg.subject.replace(/^(fwd?|rv|re|fw):\s*/i, ""), cleanText(msg.text)].filter(Boolean).join("\n\n");

    const [extracted, myIds] = await Promise.all([extractTitles(context, msg.images), getMyServiceIds()]);
    const seen = new Set<string>();

    for (const x of extracted) {
      const hit = await matchTitle(x.title, x.type, x.year ?? undefined).catch(() => null);
      if (!hit) {
        // Keep it: retried daily and added once it shows up (often pre-release).
        await addPending({ name: x.title, year: x.year, kind: x.type, userIds: targets, recommendedBy: x.recommendedBy, note: x.note });
        result.notFound.push(x.title);
        continue;
      }
      const title = await ensureTitle(hit.mediaType, hit.tmdbId);
      if (seen.has(title.id)) continue;
      seen.add(title.id);

      const existing = await entriesForTitle(title.id);
      for (const u of targets) {
        if (existing.some((e) => e.userId === u)) continue; // never downgrade
        await upsertEntry(u, title.id, {
          status: "watchlist",
          source: "email",
          recommendedBy: x.recommendedBy,
          note: x.note,
        });
      }
      if (existing.some((e) => e.userId === userId)) {
        result.alreadyHad.push({ id: title.id, title: title.title });
        continue;
      }
      const { mine: on } = splitProviders(titleProviders(title), myIds);
      result.added.push({ id: title.id, title: title.title, year: title.year, services: on.map((p) => p.name) });
    }

    await db.update(inboundEmails).set({ status: "done", userId, result }).where(eq(inboundEmails.id, msg.id));
  } catch (err) {
    console.error("inbound processing failed", err);
    result.error = "Something went wrong reading this one.";
    await db.update(inboundEmails).set({ status: "failed", userId, result }).where(eq(inboundEmails.id, msg.id));
  }
  return { userId, result };
}

export function replyText(result: InboundResult, appUrl: string | null) {
  const lines: string[] = [];
  if (result.added.length) {
    lines.push("Added to your watchlist:");
    for (const a of result.added) {
      const where = a.services.length ? `on ${a.services.join(", ")}` : "not on your services yet (I'll tell you when it arrives)";
      lines.push(`• ${a.title}${a.year ? ` (${a.year})` : ""}: ${where}`);
    }
  }
  if (result.alreadyHad.length) {
    lines.push("", "Already on your list:", ...result.alreadyHad.map((a) => `• ${a.title}`));
  }
  if (result.notFound.length) {
    lines.push("", "Couldn't find these yet. I'll keep looking and add them when they show up:", ...result.notFound.map((n) => `• ${n}`));
  }
  if (!lines.length) lines.push(result.error ?? "I couldn't spot any movies or series in that message.");
  if (appUrl) lines.push("", appUrl);
  return lines.join("\n");
}

export async function recentInbound(limit = 10) {
  return db.query.inboundEmails.findMany({
    orderBy: (t, { desc }) => [desc(t.createdAt)],
    limit,
  });
}
