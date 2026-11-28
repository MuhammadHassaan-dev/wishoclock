import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { deliveries, webhookEvents } from "@/server/db/schema";
import { newId } from "@/server/lib/ids";
import { logger } from "@/server/lib/logger";
import { addOptOut } from "./optouts";

/** Shape of the parts of Meta's webhook we care about. */
type MetaWebhook = {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        statuses?: { id: string; status: string; timestamp?: string; errors?: { code?: number; title?: string; message?: string }[] }[];
        messages?: { id: string; from: string; type?: string; text?: { body?: string }; button?: { text?: string } }[];
      };
    }[];
  }[];
};

const STOP_WORDS = /^(stop|unsubscribe|opt ?out|cancel|quit|end)\b/i;

/** Records an event once; returns false if we've already processed it. */
async function recordOnce(externalId: string, payload: unknown) {
  const inserted = await db
    .insert(webhookEvents)
    .values({ id: newId(), provider: "meta", externalId, payload: payload as object })
    .onConflictDoNothing({ target: [webhookEvents.provider, webhookEvents.externalId] })
    .returning({ id: webhookEvents.id });
  return inserted.length > 0;
}

export async function handleMetaWebhook(body: MetaWebhook) {
  let statuses = 0;
  let optOuts = 0;

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};

      for (const s of value.statuses ?? []) {
        if (!(await recordOnce(`status:${s.id}:${s.status}`, s))) continue;
        statuses++;
        const at = s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date();
        const patch: Partial<typeof deliveries.$inferInsert> = {};
        switch (s.status) {
          case "sent":
            patch.status = "sent";
            patch.sentAt = at;
            break;
          case "delivered":
            patch.status = "delivered";
            patch.deliveredAt = at;
            break;
          case "read":
            patch.status = "read";
            patch.readAt = at;
            break;
          case "failed":
            patch.status = "failed";
            patch.failedAt = at;
            patch.error = s.errors?.map((e) => `${e.code ?? ""} ${e.title ?? e.message ?? ""}`.trim()).join("; ") ?? "failed";
            break;
          default:
            continue;
        }
        // Never regress read → delivered → sent if events arrive out of order.
        const [existing] = await db.select().from(deliveries).where(eq(deliveries.providerMessageId, s.id)).limit(1);
        if (!existing) continue;
        const rank: Record<string, number> = { pending: 0, failed: 1, sent: 2, delivered: 3, read: 4, skipped: 0 };
        if (patch.status !== "failed" && rank[existing.status] >= rank[patch.status as string]) continue;
        await db.update(deliveries).set(patch).where(eq(deliveries.id, existing.id));
      }

      for (const m of value.messages ?? []) {
        if (!(await recordOnce(`message:${m.id}`, m))) continue;
        const text = m.text?.body ?? m.button?.text ?? "";
        if (STOP_WORDS.test(text.trim())) {
          await addOptOut("whatsapp", `+${m.from}`, "replied STOP on WhatsApp");
          optOuts++;
          logger.info({ from: m.from }, "whatsapp opt-out recorded");
        }
      }
    }
  }
  return { statuses, optOuts };
}
