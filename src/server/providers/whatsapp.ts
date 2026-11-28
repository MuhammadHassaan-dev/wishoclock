import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/server/lib/env";
import { logger } from "@/server/lib/logger";
import { toWhatsAppId } from "@/server/lib/phone";

/**
 * WhatsApp delivery behind a small interface so Meta Cloud API can be swapped
 * for Twilio / 360dialog / Gupshup without touching the domain code.
 *
 * Business-initiated messages MUST use pre-approved templates. Expected templates:
 *
 *  greeting_video (header: VIDEO, body: {{1}} recipient, {{2}} sender, {{3}} occasion, button: URL with {{1}} slug)
 *    "🎉 {{1}}, you've received a {{3}} greeting from {{2}}! Tap below to watch it."
 *  greeting_text  (body: {{1}} recipient, {{2}} sender, {{3}} occasion, button: URL with {{1}} slug)
 */

export type WhatsAppGreetingMessage = {
  toE164: string;
  recipientName: string;
  senderName: string;
  occasion: string;
  slug: string;
  videoUrl?: string | null;
};

export type SendResult = { providerMessageId: string };

export interface WhatsAppProvider {
  sendGreeting(msg: WhatsAppGreetingMessage): Promise<SendResult>;
}

export class WhatsAppSendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
    /** Permanent errors (invalid number, template rejected) should not be retried. */
    readonly permanent: boolean,
  ) {
    super(message);
    this.name = "WhatsAppSendError";
  }
}

// Meta error codes that won't succeed on retry.
const PERMANENT_CODES = new Set([131026, 131047, 131051, 132000, 132001, 132005, 132007, 133010, 100]);

class MetaCloudProvider implements WhatsAppProvider {
  async sendGreeting(msg: WhatsAppGreetingMessage): Promise<SendResult> {
    const e = env();
    const url = `https://graph.facebook.com/${e.WHATSAPP_API_VERSION}/${e.WHATSAPP_PHONE_NUMBER_ID}/messages`;

    const components: unknown[] = [];
    if (msg.videoUrl) {
      components.push({
        type: "header",
        parameters: [{ type: "video", video: { link: msg.videoUrl } }],
      });
    }
    components.push({
      type: "body",
      parameters: [
        { type: "text", text: msg.recipientName },
        { type: "text", text: msg.senderName },
        { type: "text", text: msg.occasion },
      ],
    });
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: msg.slug }],
    });

    const payload = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: toWhatsAppId(msg.toE164),
      type: "template",
      template: {
        name: msg.videoUrl ? e.WHATSAPP_TEMPLATE_VIDEO : e.WHATSAPP_TEMPLATE_TEXT,
        language: { code: e.WHATSAPP_TEMPLATE_LANGUAGE },
        components,
      },
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${e.WHATSAPP_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });

    const body = (await res.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { message?: string; code?: number; error_subcode?: number };
    };

    if (!res.ok || !body.messages?.[0]?.id) {
      const code = body.error?.code ?? 0;
      const permanent = res.status === 400 && PERMANENT_CODES.has(code);
      throw new WhatsAppSendError(
        body.error?.message ?? `WhatsApp API error ${res.status}`,
        res.status,
        body,
        permanent,
      );
    }
    return { providerMessageId: body.messages[0].id };
  }
}

/** Dev/test provider: logs instead of sending. */
class ConsoleWhatsAppProvider implements WhatsAppProvider {
  async sendGreeting(msg: WhatsAppGreetingMessage): Promise<SendResult> {
    logger.info(
      { to: msg.toE164, slug: msg.slug, hasVideo: Boolean(msg.videoUrl) },
      `[whatsapp:console] ${msg.recipientName}, ${msg.occasion} greeting from ${msg.senderName}`,
    );
    return { providerMessageId: `console_wa_${Date.now()}` };
  }
}

let provider: WhatsAppProvider | undefined;
export function whatsapp(): WhatsAppProvider {
  if (!provider) {
    provider = env().WHATSAPP_PROVIDER === "meta" ? new MetaCloudProvider() : new ConsoleWhatsAppProvider();
  }
  return provider;
}

/** Validates Meta's `X-Hub-Signature-256` header against the raw request body. */
export function verifyMetaSignature(rawBody: string, header: string | null): boolean {
  const secret = env().WHATSAPP_APP_SECRET;
  if (!secret) return env().NODE_ENV !== "production"; // allow local testing without a secret
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const given = header.slice("sha256=".length);
  if (given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given, "hex"), Buffer.from(expected, "hex"));
}
