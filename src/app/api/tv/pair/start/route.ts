import { NextResponse } from "next/server";
import { startPairing } from "@/lib/pairing";

export async function POST() {
  return NextResponse.json({ code: await startPairing() });
}
