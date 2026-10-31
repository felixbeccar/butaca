import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { HOME, HOUSEHOLD, LEGACY_USER_IDS, type UserId } from "./config";

export const SESSION_COOKIE = "butaca_session";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET must be set (16+ chars)");
  return s;
}

function sign(userId: string) {
  return createHmac("sha256", secret()).update(userId).digest("base64url");
}

export function sessionValue(userId: UserId) {
  return `${userId}.${sign(userId)}`;
}

export function verifySession(value: string | undefined): UserId | null {
  if (!value) return null;
  const [userId, sig] = value.split(".");
  const known = HOUSEHOLD.some((u) => u.id === userId) || LEGACY_USER_IDS.includes(userId);
  if (!known || !sig) return null;
  const expected = Buffer.from(sign(userId));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return HOME.id;
}

export function checkPassword(password: string) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) throw new Error("APP_PASSWORD must be set");
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function getUserId(): Promise<UserId> {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = verifySession(value);
  if (!userId) redirect("/login");
  // Everything after auth is per-request data (DB, cache TTLs using the clock),
  // so stop prefetch prerendering here.
  await connection();
  return userId;
}
