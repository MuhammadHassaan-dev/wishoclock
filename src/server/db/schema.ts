import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () =>
  ts("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const planEnum = pgEnum("plan", ["free", "plus", "teams"]);

export const relationshipEnum = pgEnum("relationship", [
  "partner",
  "spouse",
  "parent",
  "child",
  "sibling",
  "friend",
  "colleague",
  "manager",
  "employee",
  "client",
  "other",
]);

export const eventTypeEnum = pgEnum("event_type", [
  "birthday",
  "anniversary",
  "work_anniversary",
  "graduation",
  "new_baby",
  "custom",
]);

export const greetingStatusEnum = pgEnum("greeting_status", [
  "draft",
  "scheduled",
  "queued",
  "sending",
  "sent",
  "partially_sent",
  "failed",
  "cancelled",
]);

export const assetKindEnum = pgEnum("asset_kind", ["video", "image"]);
export const assetStatusEnum = pgEnum("asset_status", [
  "pending_upload",
  "uploaded",
  "processing",
  "ready",
  "failed",
]);

export const channelEnum = pgEnum("delivery_channel", ["whatsapp", "email"]);
export const deliveryStatusEnum = pgEnum("delivery_status", [
  "pending",
  "sent",
  "delivered",
  "read",
  "failed",
  "skipped",
]);

export const reminderKindEnum = pgEnum("reminder_kind", ["7d", "3d", "1d"]);

/* ------------------------------------------------------------------ */
/* Auth tables (Better Auth) + app-specific user columns               */
/* ------------------------------------------------------------------ */

export const user = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    // app fields
    plan: planEnum("plan").notNull().default("free"),
    videoCredits: integer("video_credits").notNull().default(3),
    timezone: text("timezone").notNull().default("UTC"),
    phone: text("phone"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);

export const session = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: ts("expires_at").notNull(),
    token: text("token").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("sessions_token_uq").on(t.token), index("sessions_user_idx").on(t.userId)],
);

export const account = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

/* ------------------------------------------------------------------ */
/* Domain                                                              */
/* ------------------------------------------------------------------ */

/** A person the user wants to greet. */
export const contacts = pgTable(
  "contacts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phoneE164: text("phone_e164"),
    email: text("email"),
    relationship: relationshipEnum("relationship").notNull().default("friend"),
    /** IANA zone, e.g. "Asia/Karachi". Drives the midnight send time. */
    timezone: text("timezone").notNull(),
    countryCode: text("country_code"),
    city: text("city"),
    notes: text("notes"),
    whatsappOptedOut: boolean("whatsapp_opted_out").notNull().default(false),
    emailOptedOut: boolean("email_opted_out").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: ts("deleted_at"),
  },
  (t) => [
    index("contacts_user_idx").on(t.userId),
    check("contacts_has_channel", sql`${t.phoneE164} IS NOT NULL OR ${t.email} IS NOT NULL`),
  ],
);

/** A recurring (or one-off) date attached to a contact. */
export const events = pgTable(
  "events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    type: eventTypeEnum("type").notNull(),
    customLabel: text("custom_label"),
    month: smallint("month").notNull(),
    day: smallint("day").notNull(),
    /** Original year (birth year / wedding year) when known: enables "turning 30". */
    year: smallint("year"),
    recurring: boolean("recurring").notNull().default(true),
    /** Resend the last greeting automatically every year without user action. */
    autoRepeat: boolean("auto_repeat").notNull().default(false),
    remindersEnabled: boolean("reminders_enabled").notNull().default(true),
    /** Materialised next midnight (UTC) in the contact's zone; indexed for reminder scans. */
    nextOccurrenceAt: ts("next_occurrence_at"),
    nextOccurrenceYear: smallint("next_occurrence_year"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("events_user_idx").on(t.userId),
    index("events_contact_idx").on(t.contactId),
    index("events_next_occurrence_idx").on(t.nextOccurrenceAt),
    check("events_month_range", sql`${t.month} BETWEEN 1 AND 12`),
    check("events_day_range", sql`${t.day} BETWEEN 1 AND 31`),
  ],
);

/** Uploaded media (raw upload → processed mp4 + thumbnail). */
export const assets = pgTable(
  "assets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: assetKindEnum("kind").notNull().default("video"),
    status: assetStatusEnum("status").notNull().default("pending_upload"),
    originalKey: text("original_key").notNull(),
    processedKey: text("processed_key"),
    thumbnailKey: text("thumbnail_key"),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    processedSizeBytes: bigint("processed_size_bytes", { mode: "number" }),
    durationSec: real("duration_sec"),
    width: integer("width"),
    height: integer("height"),
    error: text("error"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("assets_user_idx").on(t.userId)],
);

/** One scheduled delivery of a greeting for a specific occurrence (year). */
export const greetings = pgTable(
  "greetings",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    assetId: text("asset_id").references(() => assets.id, { onDelete: "set null" }),
    /** Public, unguessable id used in /g/[slug]. */
    slug: text("slug").notNull(),
    status: greetingStatusEnum("status").notNull().default("draft"),
    message: text("message").notNull().default(""),
    senderName: text("sender_name").notNull(),
    sendWhatsapp: boolean("send_whatsapp").notNull().default(true),
    sendEmail: boolean("send_email").notNull().default(true),
    occurrenceYear: smallint("occurrence_year").notNull(),
    /** Absolute UTC instant of local midnight in `timezone`. */
    scheduledFor: ts("scheduled_for").notNull(),
    timezone: text("timezone").notNull(),
    creditConsumed: boolean("credit_consumed").notNull().default(false),
    sentAt: ts("sent_at"),
    viewedAt: ts("viewed_at"),
    viewCount: integer("view_count").notNull().default(0),
    failureReason: text("failure_reason"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("greetings_slug_uq").on(t.slug),
    uniqueIndex("greetings_event_year_uq").on(t.eventId, t.occurrenceYear),
    index("greetings_user_idx").on(t.userId),
    index("greetings_due_idx").on(t.status, t.scheduledFor),
  ],
);

/** Per-channel delivery attempt/outcome for a greeting. */
export const deliveries = pgTable(
  "deliveries",
  {
    id: text("id").primaryKey(),
    greetingId: text("greeting_id")
      .notNull()
      .references(() => greetings.id, { onDelete: "cascade" }),
    channel: channelEnum("channel").notNull(),
    status: deliveryStatusEnum("status").notNull().default("pending"),
    /** Snapshot of the phone/email used, for auditability. */
    recipient: text("recipient").notNull(),
    providerMessageId: text("provider_message_id"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    sentAt: ts("sent_at"),
    deliveredAt: ts("delivered_at"),
    readAt: ts("read_at"),
    failedAt: ts("failed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("deliveries_greeting_channel_uq").on(t.greetingId, t.channel),
    index("deliveries_provider_msg_idx").on(t.providerMessageId),
  ],
);

/** Nudges sent to the *sender* before an upcoming date. */
export const reminders = pgTable(
  "reminders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    occurrenceYear: smallint("occurrence_year").notNull(),
    kind: reminderKindEnum("kind").notNull(),
    sentAt: ts("sent_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reminders_event_year_kind_uq").on(t.eventId, t.occurrenceYear, t.kind)],
);

/** Global suppression list (recipient replied STOP, bounced, etc.). */
export const optOuts = pgTable(
  "opt_outs",
  {
    id: text("id").primaryKey(),
    channel: channelEnum("channel").notNull(),
    /** E.164 phone or lower-cased email. */
    identifier: text("identifier").notNull(),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("opt_outs_channel_identifier_uq").on(t.channel, t.identifier)],
);

/** Raw provider webhook events, stored for idempotency and debugging. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    externalId: text("external_id").notNull(),
    payload: jsonb("payload").notNull(),
    receivedAt: createdAt(),
  },
  (t) => [uniqueIndex("webhook_events_provider_external_uq").on(t.provider, t.externalId)],
);

/* ------------------------------------------------------------------ */
/* Relations (for db.query.*)                                          */
/* ------------------------------------------------------------------ */

export const userRelations = relations(user, ({ many }) => ({
  contacts: many(contacts),
  events: many(events),
  greetings: many(greetings),
}));

export const contactRelations = relations(contacts, ({ one, many }) => ({
  user: one(user, { fields: [contacts.userId], references: [user.id] }),
  events: many(events),
  greetings: many(greetings),
}));

export const eventRelations = relations(events, ({ one, many }) => ({
  user: one(user, { fields: [events.userId], references: [user.id] }),
  contact: one(contacts, { fields: [events.contactId], references: [contacts.id] }),
  greetings: many(greetings),
}));

export const assetRelations = relations(assets, ({ one }) => ({
  user: one(user, { fields: [assets.userId], references: [user.id] }),
}));

export const greetingRelations = relations(greetings, ({ one, many }) => ({
  user: one(user, { fields: [greetings.userId], references: [user.id] }),
  event: one(events, { fields: [greetings.eventId], references: [events.id] }),
  contact: one(contacts, { fields: [greetings.contactId], references: [contacts.id] }),
  asset: one(assets, { fields: [greetings.assetId], references: [assets.id] }),
  deliveries: many(deliveries),
}));

export const deliveryRelations = relations(deliveries, ({ one }) => ({
  greeting: one(greetings, { fields: [deliveries.greetingId], references: [greetings.id] }),
}));

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type User = typeof user.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type NewContact = typeof contacts.$inferInsert;
export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type Asset = typeof assets.$inferSelect;
export type Greeting = typeof greetings.$inferSelect;
export type NewGreeting = typeof greetings.$inferInsert;
export type Delivery = typeof deliveries.$inferSelect;

export type Plan = (typeof planEnum.enumValues)[number];
export type Relationship = (typeof relationshipEnum.enumValues)[number];
export type EventType = (typeof eventTypeEnum.enumValues)[number];
export type GreetingStatus = (typeof greetingStatusEnum.enumValues)[number];
export type Channel = (typeof channelEnum.enumValues)[number];
export type DeliveryStatus = (typeof deliveryStatusEnum.enumValues)[number];
export type ReminderKind = (typeof reminderKindEnum.enumValues)[number];
