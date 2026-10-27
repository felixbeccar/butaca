import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionValue } from "@/lib/auth";
import { claimPairing, normalizeCode } from "@/lib/pairing";

export async function POST(request: NextRequest) {
  const { code } = (await request.json().catch(() => ({}))) as { code?: string };
  if (!code) return NextResponse.json({ status: "expired" }, { status: 400 });

  const result = await claimPairing(normalizeCode(code));
  const res = NextResponse.json({ status: result.status });
  if (result.status === "ok") {
    res.cookies.set(SESSION_COOKIE, sessionValue(result.userId), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365 * 5,
      path: "/",
    });
  }
  return res;
}
