import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/server/lib/env";
import { logger } from "@/server/lib/logger";
import { verifyMetaSignature } from "@/server/providers/whatsapp";
import { handleMetaWebhook } from "@/server/services/webhooks";

/** Meta's one-time verification handshake when you register the webhook URL. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === env().WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** Delivery status updates (sent/delivered/read/failed) and inbound replies (STOP). */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"))) {
    logger.warn("whatsapp webhook: bad signature");
    return new NextResponse("Invalid signature", { status: 401 });
  }
  try {
    const body = JSON.parse(raw);
    const result = await handleMetaWebhook(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    // Always 200 after signature passes, otherwise Meta retries aggressively and may disable the webhook.
    logger.error({ err }, "whatsapp webhook processing failed");
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
