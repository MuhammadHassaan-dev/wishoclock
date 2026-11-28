import { and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type DbOrTx } from "@/server/db";
import { contacts, events, eventTypeEnum, greetings, type Event } from "@/server/db/schema";
import { nextOccurrence } from "@/server/domain/scheduling";
import { env } from "@/server/lib/env";
import { notFound, unprocessable } from "@/server/lib/errors";
import { newId } from "@/server/lib/ids";

/* ------------------------------------------------------------------ */
/* Schemas                                                             */
/* ------------------------------------------------------------------ */

const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const eventInput = z
  .object({
    contactId: z.string().min(1),
    type: z.enum(eventTypeEnum.enumValues),
    customLabel: z.string().trim().min(1).max(60).optional().nullable(),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    year: z.number().int().min(1900).max(2100).optional().nullable(),
    recurring: z.boolean().default(true),
    autoRepeat: z.boolean().default(false),
    remindersEnabled: z.boolean().default(true),
  })
  .refine((v) => v.day <= daysInMonth[v.month - 1], {
    message: "That day does not exist in that month",
    path: ["day"],
  })
  .refine((v) => v.type !== "custom" || Boolean(v.customLabel), {
    message: "Custom events need a label",
    path: ["customLabel"],
  });
export type EventInput = z.infer<typeof eventInput>;

export const eventPatch = z.object({
  type: z.enum(eventTypeEnum.enumValues).optional(),
  customLabel: z.string().trim().min(1).max(60).optional().nullable(),
  month: z.number().int().min(1).max(12).optional(),
  day: z.number().int().min(1).max(31).optional(),
  year: z.number().int().min(1900).max(2100).optional().nullable(),
  recurring: z.boolean().optional(),
  autoRepeat: z.boolean().optional(),
  remindersEnabled: z.boolean().optional(),
});
export type EventPatch = z.infer<typeof eventPatch>;

export const eventListQuery = z.object({
  contactId: z.string().optional(),
  withinDays: z.coerce.number().int().min(1).max(366).optional(),
});

/* ------------------------------------------------------------------ */
/* Occurrence materialisation                                          */
/* ------------------------------------------------------------------ */

export function computeNext(ev: Pick<Event, "month" | "day">, timezone: string, now = new Date()) {
  return nextOccurrence(
    { month: ev.month, day: ev.day, timezone },
    { now, sendHour: env().SEND_HOUR_LOCAL },
  );
}

/** Recomputes `next_occurrence_*` for one event. */
export async function refreshEventOccurrence(eventId: string, tx: DbOrTx = db) {
  const row = await tx.query.events.findFirst({ where: eq(events.id, eventId), with: { contact: true } });
  if (!row) return;
  const occ = computeNext(row, row.contact.timezone);
  await tx
    .update(events)
    .set({ nextOccurrenceAt: occ.sendAt, nextOccurrenceYear: occ.occurrenceYear })
    .where(eq(events.id, eventId));
  return occ;
}

/** Contact time zone changed → move every event and every pending greeting. */
export async function refreshEventsForContact(contactId: string) {
  await db.transaction(async (tx) => {
    const contact = await tx.query.contacts.findFirst({ where: eq(contacts.id, contactId) });
    if (!contact) return;
    const rows = await tx.select().from(events).where(eq(events.contactId, contactId));
    for (const ev of rows) {
      const occ = computeNext(ev, contact.timezone);
      await tx
        .update(events)
        .set({ nextOccurrenceAt: occ.sendAt, nextOccurrenceYear: occ.occurrenceYear })
        .where(eq(events.id, ev.id));
      await tx
        .update(greetings)
        .set({ scheduledFor: occ.sendAt, timezone: contact.timezone, occurrenceYear: occ.occurrenceYear })
        .where(and(eq(greetings.eventId, ev.id), inArray(greetings.status, ["draft", "scheduled"])));
    }
  });
}

/* ------------------------------------------------------------------ */
/* Operations                                                          */
/* ------------------------------------------------------------------ */

const owned = (userId: string, id?: string) =>
  and(eq(events.userId, userId), id ? eq(events.id, id) : undefined);

export async function listEvents(userId: string, q: z.infer<typeof eventListQuery>) {
  const horizon = q.withinDays ? new Date(Date.now() + q.withinDays * 86_400_000) : undefined;
  return db.query.events.findMany({
    where: and(
      owned(userId),
      q.contactId ? eq(events.contactId, q.contactId) : undefined,
      horizon ? and(gte(events.nextOccurrenceAt, new Date()), lte(events.nextOccurrenceAt, horizon)) : undefined,
    ),
    with: {
      contact: { columns: { id: true, name: true, relationship: true, timezone: true, phoneE164: true, email: true } },
      greetings: {
        where: inArray(greetings.status, ["draft", "scheduled", "queued", "sending"]),
        columns: { id: true, status: true, scheduledFor: true, occurrenceYear: true, slug: true },
      },
    },
    orderBy: [asc(events.nextOccurrenceAt)],
  });
}

export async function getEvent(userId: string, id: string) {
  const row = await db.query.events.findFirst({ where: owned(userId, id), with: { contact: true } });
  if (!row) throw notFound("Event");
  return row;
}

export async function createEvent(userId: string, input: EventInput) {
  const contact = await db.query.contacts.findFirst({
    where: and(eq(contacts.id, input.contactId), eq(contacts.userId, userId), isNull(contacts.deletedAt)),
  });
  if (!contact) throw notFound("Contact");

  const occ = computeNext(input, contact.timezone);
  const [row] = await db
    .insert(events)
    .values({
      id: newId(),
      userId,
      contactId: contact.id,
      type: input.type,
      customLabel: input.type === "custom" ? input.customLabel : null,
      month: input.month,
      day: input.day,
      year: input.year ?? null,
      recurring: input.recurring,
      autoRepeat: input.autoRepeat,
      remindersEnabled: input.remindersEnabled,
      nextOccurrenceAt: occ.sendAt,
      nextOccurrenceYear: occ.occurrenceYear,
    })
    .returning();
  return { ...row, contact };
}

export async function updateEvent(userId: string, id: string, patch: EventPatch) {
  const existing = await getEvent(userId, id);
  const month = patch.month ?? existing.month;
  const day = patch.day ?? existing.day;
  if (day > daysInMonth[month - 1]) throw unprocessable("That day does not exist in that month");
  const type = patch.type ?? existing.type;
  const customLabel = type === "custom" ? (patch.customLabel ?? existing.customLabel) : null;
  if (type === "custom" && !customLabel) throw unprocessable("Custom events need a label");

  const dateChanged = month !== existing.month || day !== existing.day;
  const occ = computeNext({ month, day }, existing.contact.timezone);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(events)
      .set({
        type,
        customLabel,
        month,
        day,
        year: patch.year === undefined ? existing.year : patch.year,
        recurring: patch.recurring ?? existing.recurring,
        autoRepeat: patch.autoRepeat ?? existing.autoRepeat,
        remindersEnabled: patch.remindersEnabled ?? existing.remindersEnabled,
        nextOccurrenceAt: occ.sendAt,
        nextOccurrenceYear: occ.occurrenceYear,
      })
      .where(eq(events.id, id))
      .returning();

    if (dateChanged) {
      await tx
        .update(greetings)
        .set({ scheduledFor: occ.sendAt, occurrenceYear: occ.occurrenceYear })
        .where(and(eq(greetings.eventId, id), inArray(greetings.status, ["draft", "scheduled"])));
    }
    return row;
  });
}

export async function deleteEvent(userId: string, id: string) {
  await getEvent(userId, id);
  // Cascade removes greetings/deliveries/reminders for this event.
  await db.delete(events).where(eq(events.id, id));
}

/** Called by the worker: roll forward events whose occurrence has passed. */
export async function rollForwardPastEvents(now = new Date()) {
  const stale = await db.query.events.findMany({
    where: and(lte(events.nextOccurrenceAt, now), eq(events.recurring, true)),
    with: { contact: true },
    limit: 1000,
  });
  for (const ev of stale) {
    if (ev.contact.deletedAt) continue;
    const occ = computeNext(ev, ev.contact.timezone, now);
    // Skip if an unsent greeting still targets the current occurrence (the deliver job rolls it forward).
    const [pending] = await db
      .select({ id: greetings.id })
      .from(greetings)
      .where(
        and(
          eq(greetings.eventId, ev.id),
          eq(greetings.occurrenceYear, ev.nextOccurrenceYear ?? -1),
          inArray(greetings.status, ["scheduled", "queued", "sending"]),
        ),
      )
      .limit(1);
    if (pending) continue;
    await db
      .update(events)
      .set({ nextOccurrenceAt: occ.sendAt, nextOccurrenceYear: occ.occurrenceYear })
      .where(and(eq(events.id, ev.id), sql`${events.nextOccurrenceAt} IS NOT DISTINCT FROM ${ev.nextOccurrenceAt}`));
  }
  return stale.length;
}
