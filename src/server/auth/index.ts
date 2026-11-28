import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/server/db";
import { account, session, user, verification } from "@/server/db/schema";
import { env } from "@/server/lib/env";

const e = env();

export const auth = betterAuth({
  appName: "Wish o'clock",
  baseURL: e.BETTER_AUTH_URL ?? e.APP_URL,
  secret: e.BETTER_AUTH_SECRET,
  trustedOrigins: [e.APP_URL],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  socialProviders:
    e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: e.GOOGLE_CLIENT_ID,
            clientSecret: e.GOOGLE_CLIENT_SECRET,
          },
        }
      : {},
  user: {
    additionalFields: {
      plan: { type: "string", required: false, defaultValue: "free", input: false },
      videoCredits: {
        type: "number",
        required: false,
        defaultValue: e.FREE_VIDEO_CREDITS,
        input: false,
      },
      timezone: { type: "string", required: false, defaultValue: "UTC" },
      phone: { type: "string", required: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  rateLimit: { enabled: true, window: 60, max: 60 },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
