import { and, eq, gt, sql } from "drizzle-orm";
import type { DbOrTx } from "@/server/db";
import { user, type User } from "@/server/db/schema";
import { UNLIMITED_PLANS } from "@/server/domain/constants";
import { paymentRequired } from "@/server/lib/errors";

export const hasUnlimitedVideo = (u: Pick<User, "plan">) => UNLIMITED_PLANS.has(u.plan);

/**
 * Atomically consumes one video credit for free-plan users.
 * Returns true when a credit was consumed (and must be refunded on cancel).
 */
export async function consumeVideoCredit(tx: DbOrTx, u: Pick<User, "id" | "plan">): Promise<boolean> {
  if (hasUnlimitedVideo(u)) return false;
  const [row] = await tx
    .update(user)
    .set({ videoCredits: sql`${user.videoCredits} - 1` })
    .where(and(eq(user.id, u.id), gt(user.videoCredits, 0)))
    .returning({ remaining: user.videoCredits });
  if (!row) {
    throw paymentRequired(
      "You've used all your free video greetings this year. Upgrade to Plus for unlimited videos.",
    );
  }
  return true;
}

export async function refundVideoCredit(tx: DbOrTx, userId: string) {
  await tx
    .update(user)
    .set({ videoCredits: sql`${user.videoCredits} + 1` })
    .where(eq(user.id, userId));
}
