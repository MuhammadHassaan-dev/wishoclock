import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { deliveries, events, greetings, reminders, type Channel } from "@/server/db/schema";
import { occasionHeadline, occasionLabel } from "@/server/domain/constants";
import { occurrenceForYear, REMINDER_OFFSETS, reminderTimes, type ReminderKind } from "@/server/domain/scheduling";
import { env } from "@/server/lib/env";
import { newId, newSlug } from "@/server/lib/ids";
import { logger } from "@/server/lib/logger";
import { email, greetingEmail, reminderEmail } from "@/server/providers/email";
import { publicUrl } from "@/server/providers/storage";
import { whatsapp, WhatsAppSendError } from "@/server/providers/whatsapp";
import { enqueueDeliverGreeting } from "@/server/queue";
import { consumeVideoCredit } from "./credits";
import { computeNext, rollForwardPastEvents } from "./events";
import { greetingUrl } from "./greetings";
import { isOptedOut, optOutUrl } from "./optouts";

/* ------------------------------------------------------------------ */
/* Minute tick: claim due greetings exactly once and enqueue them     */
/* ------------------------------------------------------------------ */

export async function tickDue(limit = 500) {
  // Anything stuck in "queued" for 15+ minutes lost its job (e.g. Redis flush) → make it claimable again.
  await db.execute(sql`
    UPDATE greetings SET status = 'scheduled', updated_at = now()
    WHERE status = 'queued' AND updated_at < now() - interval '15 minutes'`);

  // Row-level locking + SKIP LOCKED makes this safe to run from several workers.
  const claimed = (await db.execute<{ id: string }>(sql`
    UPDATE greetings SET status = 'queued', updated_at = now()
    WHERE id IN (
      SELECT id FROM greetings
      WHERE status = 'scheduled' AND scheduled_for <= now()
      ORDER BY scheduled_for
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id`)) as unknown as { id: string }[];

  let enqueued = 0;
  for (const { id } of claimed) {
    try {
      await enqueueDeliverGreeting(id);
      enqueued++;
    } catch (err) {
      logger.error({ err, greetingId: id }, "failed to enqueue; will be retried by stale-queued sweep");
    }
  }
  const rolled = await rollForwardPastEvents();
  if (claimed.length || rolled) logger.info({ claimed: claimed.length, enqueued, rolled }, "tick-due");
  return { claimed: claimed.length, enqueued };
}

/* ------------------------------------------------------------------ */
/* Deliver one greeting across its channels (idempotent, retry-safe)   */
/* ------------------------------------------------------------------ */

type DeliverOpts = { attempt: number; maxAttempts: number };

class RetryableError extends Error {}

export async function deliverGreeting(greetingId: string, opts: DeliverOpts) {
  const log = logger.child({ greetingId, attempt: opts.attempt });
  const g = await db.query.greetings.findFirst({
    where: eq(greetings.id, greetingId),
    with: { contact: true, event: true, asset: true, user: true },
  });
  if (!g) return log.warn("greeting vanished");
  if (!["queued", "sending"].includes(g.status)) return log.info({ status: g.status }, "skip: not deliverable");
  if (g.contact.deletedAt) {
    await db.update(greetings).set({ status: "cancelled", failureReason: "contact deleted" }).where(eq(greetings.id, g.id));
    return;
  }

  await db.update(greetings).set({ status: "sending" }).where(eq(greetings.id, g.id));

  // Video: wait for processing on early attempts, degrade to text-only on the last one.
  let videoUrl: string | null = null;
  let thumbnailUrl: string | null = null;
  if (g.asset) {
    if (g.asset.status === "ready" && g.asset.processedKey) {
      videoUrl = await publicUrl(g.asset.processedKey);
      thumbnailUrl = g.asset.thumbnailKey ? await publicUrl(g.asset.thumbnailKey) : null;
    } else if (g.asset.status !== "failed" && opts.attempt < opts.maxAttempts) {
      throw new RetryableError(`asset ${g.asset.id} is ${g.asset.status}; waiting`);
    } else {
      log.warn({ assetStatus: g.asset.status }, "sending without video");
    }
  }

  const headline = occasionHeadline(g.event.type, g.event.customLabel);
  const occasion = occasionLabel(g.event.type, g.event.customLabel);
  const url = greetingUrl(g.slug);

  const plan: { channel: Channel; recipient: string | null; enabled: boolean; optedOut: boolean }[] = [
    { channel: "whatsapp", recipient: g.contact.phoneE164, enabled: g.sendWhatsapp, optedOut: g.contact.whatsappOptedOut },
    { channel: "email", recipient: g.contact.email, enabled: g.sendEmail, optedOut: g.contact.emailOptedOut },
  ];

  const outcomes: { channel: Channel; ok: boolean; permanent?: boolean }[] = [];

  for (const p of plan) {
    if (!p.enabled || !p.recipient) continue;

    // One row per (greeting, channel): the unique index makes retries idempotent.
    await db
      .insert(deliveries)
      .values({ id: newId(), greetingId: g.id, channel: p.channel, recipient: p.recipient })
      .onConflictDoNothing({ target: [deliveries.greetingId, deliveries.channel] });
    const [d] = await db
      .select()
      .from(deliveries)
      .where(and(eq(deliveries.greetingId, g.id), eq(deliveries.channel, p.channel)))
      .limit(1);
    if (["sent", "delivered", "read", "skipped"].includes(d.status)) {
      outcomes.push({ channel: p.channel, ok: d.status !== "skipped" });
      continue;
    }

    if (p.optedOut || (await isOptedOut(p.channel, p.recipient))) {
      await db.update(deliveries).set({ status: "skipped", error: "recipient opted out" }).where(eq(deliveries.id, d.id));
      log.info({ channel: p.channel }, "skipped: opted out");
      continue;
    }

    try {
      const result =
        p.channel === "whatsapp"
          ? await whatsapp().sendGreeting({
              toE164: p.recipient,
              recipientName: g.contact.name,
              senderName: g.senderName,
              occasion,
              slug: g.slug,
              videoUrl,
            })
          : await email().send({
              to: p.recipient,
              ...greetingEmail({
                recipientName: g.contact.name,
                senderName: g.senderName,
                headline,
                message: g.message,
                greetingUrl: url,
                thumbnailUrl,
                unsubscribeUrl: optOutUrl("email", p.recipient),
              }),
              headers: { "List-Unsubscribe": `<${optOutUrl("email", p.recipient)}>` },
            });

      await db
        .update(deliveries)
        .set({ status: "sent", providerMessageId: result.providerMessageId, sentAt: new Date(), attempts: sql`${deliveries.attempts} + 1`, error: null })
        .where(eq(deliveries.id, d.id));
      outcomes.push({ channel: p.channel, ok: true });
      log.info({ channel: p.channel, providerMessageId: result.providerMessageId }, "sent");
    } catch (err) {
      const permanent = err instanceof WhatsAppSendError && err.permanent;
      const message = (err as Error).message.slice(0, 1000);
      await db
        .update(deliveries)
        .set({ status: "failed", error: message, failedAt: new Date(), attempts: sql`${deliveries.attempts} + 1` })
        .where(eq(deliveries.id, d.id));
      outcomes.push({ channel: p.channel, ok: false, permanent });
      log.error({ err, channel: p.channel, permanent }, "channel failed");
    }
  }

  const sentCount = outcomes.filter((o) => o.ok).length;
  const failed = outcomes.filter((o) => !o.ok);
  const retryable = failed.some((f) => !f.permanent) && opts.attempt < opts.maxAttempts;

  if (retryable) {
    // Keep "sending" so the retry picks it up; already-sent channels are skipped next time.
    throw new RetryableError(`${failed.length} channel(s) failed; retrying`);
  }

  const finalStatus = sentCount === 0 ? "failed" : failed.length ? "partially_sent" : "sent";
  await db
    .update(greetings)
    .set({
      status: finalStatus,
      sentAt: sentCount ? new Date() : null,
      failureReason: failed.length ? failed.map((f) => f.channel).join(",") + " failed" : null,
    })
    .where(eq(greetings.id, g.id));
  log.info({ finalStatus }, "delivery finished");

  await rollForward(g.id);
}

/** After a send, move the event forward and (optionally) pre-create next year's greeting. */
async function rollForward(greetingId: string) {
  const g = await db.query.greetings.findFirst({
    where: eq(greetings.id, greetingId),
    with: { event: true, contact: true, user: true },
  });
  if (!g || !g.event.recurring) return;

  const next = computeNext(g.event, g.contact.timezone, new Date(g.scheduledFor.getTime() + 60_000));
  await db
    .update(events)
    .set({ nextOccurrenceAt: next.sendAt, nextOccurrenceYear: next.occurrenceYear })
    .where(eq(events.id, g.event.id));

  if (!g.event.autoRepeat) return;
  await db.transaction(async (tx) => {
    let creditConsumed = false;
    let status: "scheduled" | "draft" = "scheduled";
    if (g.assetId) {
      try {
        creditConsumed = await consumeVideoCredit(tx, g.user);
      } catch {
        status = "draft"; // out of credits → leave a draft; reminders will nudge the sender
      }
    }
    await tx
      .insert(greetings)
      .values({
        id: newId(),
        slug: newSlug(),
        userId: g.userId,
        eventId: g.eventId,
        contactId: g.contactId,
        assetId: g.assetId,
        status,
        message: g.message,
        senderName: g.senderName,
        sendWhatsapp: g.sendWhatsapp,
        sendEmail: g.sendEmail,
        occurrenceYear: next.occurrenceYear,
        scheduledFor: next.sendAt,
        timezone: g.contact.timezone,
        creditConsumed,
      })
      .onConflictDoNothing({ target: [greetings.eventId, greetings.occurrenceYear] });
  });
}

/* ------------------------------------------------------------------ */
/* Reminder tick: nudge senders 7/3/1 days before a date              */
/* ------------------------------------------------------------------ */

export async function tickReminders(now = new Date()) {
  const horizon = new Date(now.getTime() + 8 * 86_400_000);
  const rows = await db.query.events.findMany({
    where: and(eq(events.remindersEnabled, true), gte(events.nextOccurrenceAt, now), lte(events.nextOccurrenceAt, horizon)),
    with: { contact: true, user: true, greetings: { columns: { occurrenceYear: true, status: true } } },
    limit: 2000,
  });

  let sent = 0;
  for (const ev of rows) {
    if (ev.contact.deletedAt || !ev.nextOccurrenceYear || !ev.user.email) continue;
    const alreadyHandled = ev.greetings.some(
      (g) => g.occurrenceYear === ev.nextOccurrenceYear && ["scheduled", "queued", "sending", "sent", "partially_sent"].includes(g.status),
    );
    if (alreadyHandled) continue;

    const occ = occurrenceForYear({ month: ev.month, day: ev.day, timezone: ev.contact.timezone }, ev.nextOccurrenceYear, {
      sendHour: env().SEND_HOUR_LOCAL,
    });
    const times = reminderTimes(occ, ev.user.timezone || "UTC");

    for (const kind of Object.keys(REMINDER_OFFSETS) as ReminderKind[]) {
      const at = times[kind];
      // Due, and not older than a day (don't spam stale reminders after downtime).
      if (at > now || at < new Date(now.getTime() - 86_400_000)) continue;
      const inserted = await db
        .insert(reminders)
        .values({ id: newId(), userId: ev.userId, eventId: ev.id, occurrenceYear: ev.nextOccurrenceYear, kind })
        .onConflictDoNothing({ target: [reminders.eventId, reminders.occurrenceYear, reminders.kind] })
        .returning({ id: reminders.id });
      if (!inserted.length) continue;

      try {
        await email().send({
          to: ev.user.email,
          ...reminderEmail({
            senderName: ev.user.name,
            contactName: ev.contact.name,
            occasion: occasionLabel(ev.type, ev.customLabel),
            daysLeft: REMINDER_OFFSETS[kind],
            localDate: occ.localDate,
            createUrl: `${env().APP_URL}/app/events/${ev.id}/greet`,
          }),
        });
        sent++;
      } catch (err) {
        logger.error({ err, eventId: ev.id, kind }, "reminder email failed");
      }
    }
  }
  if (sent) logger.info({ sent }, "tick-reminders");
  return { scanned: rows.length, sent };
}
