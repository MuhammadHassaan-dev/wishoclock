import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { contacts, events, greetings, relationshipEnum } from "@/server/db/schema";
import { isValidTimezone } from "@/server/domain/constants";
import { notFound, unprocessable } from "@/server/lib/errors";
import { newId } from "@/server/lib/ids";
import { normalizePhone } from "@/server/lib/phone";
import type { Pagination } from "@/server/lib/api";

/* ------------------------------------------------------------------ */
/* Schemas                                                             */
/* ------------------------------------------------------------------ */

export const contactInput = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(32).optional().nullable(),
  email: z.email().max(254).optional().nullable(),
  relationship: z.enum(relationshipEnum.enumValues).default("friend"),
  timezone: z.string().min(1).max(64).refine(isValidTimezone, "Unknown IANA time zone"),
  countryCode: z.string().length(2).toUpperCase().optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});
export type ContactInput = z.infer<typeof contactInput>;

export const contactPatch = contactInput.partial();
export type ContactPatch = z.infer<typeof contactPatch>;

export const contactListQuery = z.object({
  q: z.string().trim().max(120).optional(),
});

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function resolveChannels(input: { phone?: string | null; email?: string | null; countryCode?: string | null }) {
  let phoneE164: string | null = null;
  if (input.phone) {
    const parsed = normalizePhone(input.phone, input.countryCode);
    if (!parsed) throw unprocessable("Phone number is not valid", { field: "phone" });
    phoneE164 = parsed.e164;
  }
  const email = input.email ? input.email.trim().toLowerCase() : null;
  return { phoneE164, email };
}

const ownedActive = (userId: string, id?: string) =>
  and(eq(contacts.userId, userId), isNull(contacts.deletedAt), id ? eq(contacts.id, id) : undefined);

/* ------------------------------------------------------------------ */
/* Operations                                                          */
/* ------------------------------------------------------------------ */

export async function listContacts(userId: string, q: string | undefined, page: Pagination) {
  const where = and(
    ownedActive(userId),
    q ? or(ilike(contacts.name, `%${q}%`), ilike(contacts.email, `%${q}%`)) : undefined,
  );
  const [items, [{ count }]] = await Promise.all([
    db.query.contacts.findMany({
      where,
      with: { events: { orderBy: (e, { asc }) => [asc(e.nextOccurrenceAt)] } },
      orderBy: [desc(contacts.createdAt)],
      limit: page.limit,
      offset: page.offset,
    }),
    db.select({ count: sql<number>`count(*)::int` }).from(contacts).where(where),
  ]);
  return { items, total: count, limit: page.limit, offset: page.offset };
}

export async function getContact(userId: string, id: string) {
  const row = await db.query.contacts.findFirst({
    where: ownedActive(userId, id),
    with: { events: true },
  });
  if (!row) throw notFound("Contact");
  return row;
}

export async function createContact(userId: string, input: ContactInput) {
  const { phoneE164, email } = resolveChannels(input);
  if (!phoneE164 && !email) {
    throw unprocessable("Provide a WhatsApp number or an email address (or both)");
  }
  const [row] = await db
    .insert(contacts)
    .values({
      id: newId(),
      userId,
      name: input.name,
      phoneE164,
      email,
      relationship: input.relationship,
      timezone: input.timezone,
      countryCode: input.countryCode ?? null,
      city: input.city ?? null,
      notes: input.notes ?? null,
    })
    .returning();
  return row;
}

export async function updateContact(userId: string, id: string, patch: ContactPatch) {
  const existing = await getContact(userId, id);
  const channels =
    patch.phone !== undefined || patch.email !== undefined || patch.countryCode !== undefined
      ? resolveChannels({
          phone: patch.phone === undefined ? existing.phoneE164 : patch.phone,
          email: patch.email === undefined ? existing.email : patch.email,
          countryCode: patch.countryCode ?? existing.countryCode,
        })
      : { phoneE164: existing.phoneE164, email: existing.email };

  if (!channels.phoneE164 && !channels.email) {
    throw unprocessable("A contact needs at least a WhatsApp number or an email address");
  }

  const [row] = await db
    .update(contacts)
    .set({
      name: patch.name ?? existing.name,
      phoneE164: channels.phoneE164,
      email: channels.email,
      relationship: patch.relationship ?? existing.relationship,
      timezone: patch.timezone ?? existing.timezone,
      countryCode: patch.countryCode === undefined ? existing.countryCode : patch.countryCode,
      city: patch.city === undefined ? existing.city : patch.city,
      notes: patch.notes === undefined ? existing.notes : patch.notes,
      // Changing the number/email is an explicit re-consent by the sender.
      whatsappOptedOut: patch.phone !== undefined ? false : existing.whatsappOptedOut,
      emailOptedOut: patch.email !== undefined ? false : existing.emailOptedOut,
    })
    .where(eq(contacts.id, id))
    .returning();

  // Time zone changes move every pending greeting for this contact.
  if (patch.timezone && patch.timezone !== existing.timezone) {
    const { refreshEventsForContact } = await import("./events");
    await refreshEventsForContact(id);
  }
  return row;
}

/** Soft-deletes the contact and cancels anything still pending for them. */
export async function deleteContact(userId: string, id: string) {
  await getContact(userId, id);
  await db.transaction(async (tx) => {
    await tx.update(contacts).set({ deletedAt: new Date() }).where(eq(contacts.id, id));
    await tx
      .update(greetings)
      .set({ status: "cancelled", failureReason: "contact deleted" })
      .where(and(eq(greetings.contactId, id), sql`${greetings.status} IN ('draft','scheduled')`));
    await tx.update(events).set({ remindersEnabled: false, nextOccurrenceAt: null }).where(eq(events.contactId, id));
  });
}
