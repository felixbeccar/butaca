import "server-only";
import { randomInt } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { tvPairings } from "@/db/schema";
import type { UserId } from "./config";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
const TTL = 10 * 60 * 1000;

export async function startPairing() {
  const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  await db.insert(tvPairings).values({ code, status: "pending", expiresAt: new Date(Date.now() + TTL) });
  return code;
}

export function normalizeCode(code: string) {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export async function approvePairing(code: string, userId: UserId) {
  const res = await db
    .update(tvPairings)
    .set({ status: "approved", userId })
    .where(and(eq(tvPairings.code, code), eq(tvPairings.status, "pending"), gt(tvPairings.expiresAt, new Date())))
    .returning({ code: tvPairings.code });
  return res.length > 0;
}

// Returns the approving user once, then the code is spent.
export async function claimPairing(code: string): Promise<{ status: "pending" | "expired" } | { status: "ok"; userId: UserId }> {
  const row = await db.query.tvPairings.findFirst({ where: eq(tvPairings.code, code) });
  if (!row || row.expiresAt.getTime() < Date.now() || row.status === "claimed") return { status: "expired" };
  if (row.status !== "approved" || !row.userId) return { status: "pending" };
  const res = await db
    .update(tvPairings)
    .set({ status: "claimed" })
    .where(and(eq(tvPairings.code, code), eq(tvPairings.status, "approved")))
    .returning({ code: tvPairings.code });
  return res.length > 0 ? { status: "ok", userId: row.userId as UserId } : { status: "expired" };
}
