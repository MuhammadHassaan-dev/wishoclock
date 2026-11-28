import { and, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import {
  assets,
  contacts,
  deliveries,
  events,
  greetings,
  greetingStatusEnum,
  type User,
} from "@/server/db/schema";
import { LIMITS, occasionHeadline, occasionLabel } from "@/server/domain/constants";
import { formatInZone, isTodayInZone, milestoneNumber } from "@/server/domain/scheduling";
import { env } from "@/server/lib/env";
import { conflict, notFound, unprocessable } from "@/server/lib/errors";
import { newId, newSlug } from "@/server/lib/ids";
import type { Pagination } from "@/server/lib/api";
import { publicUrl } from "@/server/providers/storage";
import { deliverJobId, greetingsQueue } from "@/server/queue";
import { consumeVideoCredit, refundVideoCredit } from "./credits";
import { computeNext } from "./events";

/* ------------------------------------------------------------------ */
/* Schemas                                                             */
/* ------------------------------------------------------------------ */

export const greetingInput = z.object({
  eventId: z.string().min(1),
  message: z.string().trim().max(LIMITS.maxMessageChars).default(""),
  assetId: z.string().min(1).optional().nullable(),
  sendWhatsapp: z.boolean().default(true),
  sendEmail: z.boolean().default(true),
  /** If it's already the event's day in the recipient's zone, send right away. */
  sendNowIfToday: z.boolean().default(true),
});
export type GreetingInput = z.infer<typeof greetingInput>;

export const greetingPatch = z.object({
  message: z.string().trim().max(LIMITS.maxMessageChars).optional(),
  assetId: z.string().min(1).optional().nullable(),
  sendWhatsapp: z.boolean().optional(),
  sendEmail: z.boolean().optional(),
});
export type GreetingPatch = z.infer<typeof greetingPatch>;

export const greetingListQuery = z.object({
  status: z.enum(greetingStatusEnum.enumValues).optional(),
  contactId: z.string().optional(),
});

const EDITABLE = ["draft", "scheduled"] as const;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const owned = (userId: string, id?: string) =>
  and(eq(greetings.userId, userId), id ? eq(greetings.id, id) : undefined);

async function assertUsableAsset(userId: string, assetId: string) {
  const [asset] = await db.select().from(assets).where(and(eq(assets.id, assetId), eq(assets.userId, userId))).limit(1);
  if (!asset) throw notFound("Upload");
  if (asset.status === "pending_upload") throw unprocessable("Finish uploading the video first");
  if (asset.status === "failed") throw unprocessable("That video failed to process; upload it again");
  return asset;
}

export const greetingUrl = (slug: string) => `${env().APP_URL}/g/${slug}`;

async function decorate<T extends { slug: string; scheduledFor: Date; timezone: string; asset?: { status: string; processedKey: string | null; thumbnailKey: string | null } | null }>(g: T) {
  const ready = g.asset?.status === "ready";
  return {
    ...g,
    url: greetingUrl(g.slug),
    scheduledForLocal: formatInZone(g.scheduledFor, g.timezone),
    playbackUrl: ready && g.asset?.processedKey ? await publicUrl(g.asset.processedKey) : null,
    thumbnailUrl: ready && g.asset?.thumbnailKey ? await publicUrl(g.asset.thumbnailKey) : null,
  };
}

const fullWith = {
  contact: { columns: { id: true, name: true, relationship: true, timezone: true, phoneE164: true, email: true } },
  event: true,
  asset: true,
  deliveries: true,
} as const;

/* ------------------------------------------------------------------ */
/* Operations                                                          */
/* ------------------------------------------------------------------ */

export async function listGreetings(userId: string, q: z.infer<typeof greetingListQuery>, page: Pagination) {
  const where = and(
    owned(userId),
    q.status ? eq(greetings.status, q.status) : undefined,
    q.contactId ? eq(greetings.contactId, q.contactId) : undefined,
  );
  const [rows, [{ count }]] = await Promise.all([
    db.query.greetings.findMany({ where, with: fullWith, orderBy: [desc(greetings.scheduledFor)], limit: page.limit, offset: page.offset }),
    db.select({ count: sql<number>`count(*)::int` }).from(greetings).where(where),
  ]);
  return { items: await Promise.all(rows.map(decorate)), total: count, limit: page.limit, offset: page.offset };
}

export async function getGreeting(userId: string, id: string) {
  const row = await db.query.greetings.findFirst({ where: owned(userId, id), with: fullWith });
  if (!row) throw notFound("Greeting");
  return decorate(row);
}

export async function createGreeting(user: User, input: GreetingInput) {
  const event = await db.query.events.findFirst({
    where: and(eq(events.id, input.eventId), eq(events.userId, user.id)),
    with: { contact: true },
  });
  if (!event || event.contact.deletedAt) throw notFound("Event");
  const contact = event.contact;

  const canWhatsapp = input.sendWhatsapp && Boolean(contact.phoneE164) && !contact.whatsappOptedOut;
  const canEmail = input.sendEmail && Boolean(contact.email) && !contact.emailOptedOut;
  if (!canWhatsapp && !canEmail) {
    throw unprocessable("No delivery channel available: add a WhatsApp number or email for this contact, or enable a channel");
  }
  if (input.assetId) await assertUsableAsset(user.id, input.assetId);

  // When: next local midnight, or right now if it's already the day and midnight has passed.
  const now = new Date();
  const tzInput = { month: event.month, day: event.day, timezone: contact.timezone };
  let occ = computeNext(event, contact.timezone, now);
  let scheduledFor = occ.sendAt;
  const localYearNow = Number(new Intl.DateTimeFormat("en-US", { timeZone: contact.timezone, year: "numeric" }).format(now));
  if (input.sendNowIfToday && isTodayInZone(tzInput, now) && occ.occurrenceYear !== localYearNow) {
    occ = { ...occ, occurrenceYear: localYearNow };
    scheduledFor = now;
  }

  return db.transaction(async (tx) => {
    const existing = await tx.query.greetings.findFirst({
      where: and(eq(greetings.eventId, event.id), eq(greetings.occurrenceYear, occ.occurrenceYear)),
    });
    if (existing && !["cancelled", "failed"].includes(existing.status)) {
      throw conflict("A greeting already exists for this date. Edit it instead.", { greetingId: existing.id, status: existing.status });
    }

    const creditConsumed = input.assetId ? await consumeVideoCredit(tx, user) : false;
    const values = {
      userId: user.id,
      eventId: event.id,
      contactId: contact.id,
      assetId: input.assetId ?? null,
      status: "scheduled" as const,
      message: input.message,
      senderName: user.name,
      sendWhatsapp: canWhatsapp,
      sendEmail: canEmail,
      occurrenceYear: occ.occurrenceYear,
      scheduledFor,
      timezone: contact.timezone,
      creditConsumed,
      sentAt: null,
      failureReason: null,
    };

    let row;
    if (existing) {
      // Reactivate a cancelled/failed row for the same occurrence (keeps the slug stable).
      await tx.delete(deliveries).where(eq(deliveries.greetingId, existing.id));
      [row] = await tx.update(greetings).set(values).where(eq(greetings.id, existing.id)).returning();
    } else {
      [row] = await tx.insert(greetings).values({ id: newId(), slug: newSlug(), ...values }).returning();
    }
    return decorate({ ...row, asset: null });
  });
}

export async function updateGreeting(user: User, id: string, patch: GreetingPatch) {
  const existing = await db.query.greetings.findFirst({ where: owned(user.id, id), with: { contact: true } });
  if (!existing) throw notFound("Greeting");
  if (!(EDITABLE as readonly string[]).includes(existing.status)) {
    throw conflict(`A ${existing.status} greeting can no longer be edited`);
  }
  if (patch.assetId) await assertUsableAsset(user.id, patch.assetId);

  const sendWhatsapp = patch.sendWhatsapp ?? existing.sendWhatsapp;
  const sendEmail = patch.sendEmail ?? existing.sendEmail;
  const canWhatsapp = sendWhatsapp && Boolean(existing.contact.phoneE164) && !existing.contact.whatsappOptedOut;
  const canEmail = sendEmail && Boolean(existing.contact.email) && !existing.contact.emailOptedOut;
  if (!canWhatsapp && !canEmail) throw unprocessable("At least one delivery channel must remain enabled");

  return db.transaction(async (tx) => {
    let creditConsumed = existing.creditConsumed;
    const nextAssetId = patch.assetId === undefined ? existing.assetId : patch.assetId;
    if (nextAssetId && !existing.assetId && !creditConsumed) creditConsumed = await consumeVideoCredit(tx, user);
    if (!nextAssetId && existing.assetId && creditConsumed) {
      await refundVideoCredit(tx, user.id);
      creditConsumed = false;
    }
    const [row] = await tx
      .update(greetings)
      .set({
        message: patch.message ?? existing.message,
        assetId: nextAssetId,
        sendWhatsapp: canWhatsapp,
        sendEmail: canEmail,
        creditConsumed,
      })
      .where(eq(greetings.id, id))
      .returning();
    return row;
  });
}

export async function cancelGreeting(user: User, id: string) {
  const existing = await db.query.greetings.findFirst({ where: owned(user.id, id) });
  if (!existing) throw notFound("Greeting");
  if (existing.status === "cancelled") return existing;
  if (!["draft", "scheduled", "queued"].includes(existing.status)) {
    throw conflict(`A ${existing.status} greeting cannot be cancelled`);
  }
  if (existing.status === "queued") {
    // Try to pull the job before a worker picks it up; if it's already active, refuse.
    const job = await greetingsQueue().getJob(deliverJobId(id));
    if (job) {
      const state = await job.getState();
      if (state === "active") throw conflict("This greeting is being sent right now");
      await job.remove().catch(() => undefined);
    }
  }
  return db.transaction(async (tx) => {
    if (existing.creditConsumed) await refundVideoCredit(tx, user.id);
    const [row] = await tx
      .update(greetings)
      .set({ status: "cancelled", creditConsumed: false, failureReason: "cancelled by sender" })
      .where(and(eq(greetings.id, id), inArray(greetings.status, ["draft", "scheduled", "queued"])))
      .returning();
    if (!row) throw conflict("Greeting changed state while cancelling; refresh and try again");
    return row;
  });
}

/* ------------------------------------------------------------------ */
/* Public greeting page                                                */
/* ------------------------------------------------------------------ */

export type PublicGreeting = NonNullable<Awaited<ReturnType<typeof getPublicGreeting>>>;

/** Visible once the send time has arrived (so recipients never see a greeting early). */
export async function getPublicGreeting(slug: string) {
  const row = await db.query.greetings.findFirst({
    where: and(
      eq(greetings.slug, slug),
      or(inArray(greetings.status, ["sent", "partially_sent", "sending", "queued"]), lte(greetings.scheduledFor, new Date())),
      sql`${greetings.status} <> 'cancelled'`,
    ),
    with: {
      contact: { columns: { name: true } },
      event: { columns: { type: true, customLabel: true, year: true } },
      asset: true,
    },
  });
  if (!row) return null;
  const ready = row.asset?.status === "ready";
  return {
    slug: row.slug,
    recipientName: row.contact.name,
    senderName: row.senderName,
    message: row.message,
    headline: occasionHeadline(row.event.type, row.event.customLabel),
    occasion: occasionLabel(row.event.type, row.event.customLabel),
    milestone: milestoneNumber(row.event.year, row.occurrenceYear),
    videoUrl: ready && row.asset?.processedKey ? await publicUrl(row.asset.processedKey) : null,
    thumbnailUrl: ready && row.asset?.thumbnailKey ? await publicUrl(row.asset.thumbnailKey) : null,
    occurrenceYear: row.occurrenceYear,
  };
}

export async function recordView(slug: string) {
  await db
    .update(greetings)
    .set({ viewCount: sql`${greetings.viewCount} + 1`, viewedAt: sql`COALESCE(${greetings.viewedAt}, now())` })
    .where(eq(greetings.slug, slug));
}

/** Dashboard summary numbers. */
export async function stats(userId: string) {
  const [[c], [e], [g], [s]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(contacts).where(and(eq(contacts.userId, userId), isNull(contacts.deletedAt))),
    db.select({ n: sql<number>`count(*)::int` }).from(events).where(eq(events.userId, userId)),
    db.select({ n: sql<number>`count(*)::int` }).from(greetings).where(and(eq(greetings.userId, userId), eq(greetings.status, "scheduled"))),
    db.select({ n: sql<number>`count(*)::int` }).from(greetings).where(and(eq(greetings.userId, userId), inArray(greetings.status, ["sent", "partially_sent"]))),
  ]);
  return { contacts: c.n, events: e.n, scheduled: g.n, sent: s.n };
}
