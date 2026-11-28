import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { user, type User } from "@/server/db/schema";
import { isValidTimezone } from "@/server/domain/constants";
import { unprocessable } from "@/server/lib/errors";
import { normalizePhone } from "@/server/lib/phone";
import { hasUnlimitedVideo } from "./credits";
import { stats } from "./greetings";

export const mePatch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  timezone: z.string().refine(isValidTimezone, "Unknown IANA time zone").optional(),
  phone: z.string().trim().max(32).nullable().optional(),
});

export function publicUser(u: User) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    image: u.image,
    plan: u.plan,
    timezone: u.timezone,
    phone: u.phone,
    videoCredits: hasUnlimitedVideo(u) ? null : u.videoCredits,
    unlimitedVideo: hasUnlimitedVideo(u),
    createdAt: u.createdAt,
  };
}

export async function getMe(u: User) {
  return { ...publicUser(u), stats: await stats(u.id) };
}

export async function updateMe(u: User, patch: z.infer<typeof mePatch>) {
  let phone = u.phone;
  if (patch.phone !== undefined) {
    if (patch.phone === null || patch.phone === "") phone = null;
    else {
      const parsed = normalizePhone(patch.phone);
      if (!parsed) throw unprocessable("Phone number is not valid (use international format, e.g. +92...)");
      phone = parsed.e164;
    }
  }
  const [row] = await db
    .update(user)
    .set({ name: patch.name ?? u.name, timezone: patch.timezone ?? u.timezone, phone })
    .where(eq(user.id, u.id))
    .returning();
  return publicUser(row);
}
