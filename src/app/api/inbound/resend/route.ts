import { NextResponse, after, type NextRequest } from "next/server";
import { Resend } from "resend";
import type { ExtractImage } from "@/lib/extract";
import { claimInbound, processInbound, replyText } from "@/lib/inbound";

export const maxDuration = 120;

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function header(req: NextRequest, name: string) {
  return req.headers.get(`svix-${name}`) ?? req.headers.get(`webhook-${name}`) ?? "";
}

// Resend calls this for every email sent to the inbound address.
export async function POST(request: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const apiKey = process.env.RESEND_API_KEY;
  if (!secret || !apiKey) return NextResponse.json({ error: "not configured" }, { status: 503 });

  const resend = new Resend(apiKey);
  const payload = await request.text();
  let event;
  try {
    event = resend.webhooks.verify({
      payload,
      headers: { id: header(request, "id"), timestamp: header(request, "timestamp"), signature: header(request, "signature") },
      webhookSecret: secret,
    });
  } catch {
    return NextResponse.json({ error: "bad signature" }, { status: 401 });
  }
  if (event.type !== "email.received") return NextResponse.json({ ok: true });

  const { email_id, from, subject } = event.data;
  if (!(await claimInbound(email_id, from, subject ?? ""))) return NextResponse.json({ ok: true, duplicate: true });

  // Acknowledge fast; reading the email and asking Claude can take a while.
  after(async () => {
    const { data: email, error } = await resend.emails.receiving.get(email_id);
    if (error || !email) {
      console.error("could not fetch inbound email", error);
      return;
    }

    const images: ExtractImage[] = [];
    for (const a of email.attachments ?? []) {
      if (images.length >= MAX_IMAGES || !IMAGE_TYPES.has(a.content_type) || a.size > MAX_IMAGE_BYTES) continue;
      const { data: att } = await resend.emails.receiving.attachments.get({ emailId: email_id, id: a.id });
      if (!att?.download_url) continue;
      const res = await fetch(att.download_url);
      if (!res.ok) continue;
      images.push({
        mediaType: a.content_type as ExtractImage["mediaType"],
        data: Buffer.from(await res.arrayBuffer()).toString("base64"),
      });
    }

    const text = email.text ?? (email.html ?? "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ");
    const { userId, result } = await processInbound({ id: email_id, from, subject: subject ?? "", text, images });
    if (!userId || !result) return; // unknown sender: stay silent

    const replyFrom = process.env.INBOUND_ADDRESS;
    if (!replyFrom) return;
    const { error: sendError } = await resend.emails.send({
      from: `Butaca <${replyFrom}>`,
      to: from,
      subject: `Re: ${subject || "your recommendation"}`,
      text: replyText(result, process.env.APP_URL ?? null),
      headers: email.message_id ? { "In-Reply-To": email.message_id, References: email.message_id } : undefined,
    });
    if (sendError) console.error("reply failed", sendError);
  });

  return NextResponse.json({ ok: true });
}
