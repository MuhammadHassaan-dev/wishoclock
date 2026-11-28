import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { user as userTable, type User } from "@/server/db/schema";
import { unauthorized } from "@/server/lib/errors";
import { auth } from "./index";

export type AuthContext = { user: User; sessionId: string };

/** Resolves the signed-in user from request headers (cookie or bearer). */
export async function getAuth(headers: Headers): Promise<AuthContext | null> {
  const s = await auth.api.getSession({ headers });
  if (!s) return null;
  // Re-read from our table so app columns (plan, credits) are always fresh and typed.
  const [u] = await db.select().from(userTable).where(eq(userTable.id, s.user.id)).limit(1);
  if (!u) return null;
  return { user: u, sessionId: s.session.id };
}

export async function requireAuth(headers: Headers): Promise<AuthContext> {
  const ctx = await getAuth(headers);
  if (!ctx) throw unauthorized();
  return ctx;
}
