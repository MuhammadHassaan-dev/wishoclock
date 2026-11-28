import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, type DbOrTx } from "@/server/db";
import { contacts, optOuts, type Channel } from "@/server/db/schema";
import { env } from "@/server/lib/env";
import { newId } from "@/server/lib/ids";

export const normalizeIdentifier = (channel: Channel, id: string) =>
  channel === "email" ? id.trim().toLowerCase() : id.trim();

export async function isOptedOut(channel: Channel, identifier: string, tx: DbOrTx = db) {
  const [row] = await tx
    .select({ id: optOuts.id })
    .from(optOuts)
    .where(and(eq(optOuts.channel, channel), eq(optOuts.identifier, normalizeIdentifier(channel, identifier))))
    .limit(1);
  return Boolean(row);
}

/** Adds to the global suppression list and flags every contact row using that identifier. */
export async function addOptOut(channel: Channel, identifier: string, reason: string) {
  const ident = normalizeIdentifier(channel, identifier);
  await db.transaction(async (tx) => {
    await tx
      .insert(optOuts)
      .values({ id: newId(), channel, identifier: ident, reason })
      .onConflictDoNothing({ target: [optOuts.channel, optOuts.identifier] });
    if (channel === "whatsapp") {
      await tx.update(contacts).set({ whatsappOptedOut: true }).where(eq(contacts.phoneE164, ident));
    } else {
      await tx.update(contacts).set({ emailOptedOut: true }).where(eq(contacts.email, ident));
    }
  });
}

/** Signed, non-guessable token embedded in unsubscribe links. */
export function optOutToken(channel: Channel, identifier: string): string {
  const ident = normalizeIdentifier(channel, identifier);
  const sig = createHmac("sha256", env().BETTER_AUTH_SECRET).update(`${channel}:${ident}`).digest("base64url");
  return Buffer.from(JSON.stringify({ c: channel, i: ident, s: sig })).toString("base64url");
}

export function verifyOptOutToken(token: string): { channel: Channel; identifier: string } | null {
  try {
    const { c, i, s } = JSON.parse(Buffer.from(token, "base64url").toString("utf8")) as {
      c: Channel;
      i: string;
      s: string;
    };
    const expected = createHmac("sha256", env().BETTER_AUTH_SECRET).update(`${c}:${i}`).digest("base64url");
    if (s.length !== expected.length) return null;
    if (!timingSafeEqual(Buffer.from(s), Buffer.from(expected))) return null;
    return { channel: c, identifier: i };
  } catch {
    return null;
  }
}

export const optOutUrl = (channel: Channel, identifier: string) =>
  `${env().APP_URL}/api/v1/public/opt-out?token=${optOutToken(channel, identifier)}`;
