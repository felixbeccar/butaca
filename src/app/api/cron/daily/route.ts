import { NextResponse, type NextRequest } from "next/server";
import { runDailyCheck } from "@/lib/arrivals";

export const maxDuration = 300;

// Called by Vercel Cron (see vercel.json) with Authorization: Bearer $CRON_SECRET.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const report = await runDailyCheck();
  console.log(
    `daily check: ${report.checked} waiting titles checked, ${report.arrived.length} arrived, ${report.resolved.length} found, email ${report.emailed ? "sent" : "not needed"}`,
  );
  return NextResponse.json(report);
}
