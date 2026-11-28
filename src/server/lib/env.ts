import { z } from "zod";

/** Only used when BETTER_AUTH_SECRET is unset outside production (and at build time). */
const DEV_SECRET = "dev-only-secret-not-for-production-use-0000000000";

const bool = z
  .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0"), z.literal("")])
  .optional()
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
  APP_URL: z.url().default("http://localhost:3000"),

  DATABASE_URL: z.string().min(1).default("postgres://postgres:postgres@localhost:5432/greetings"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),

  BETTER_AUTH_SECRET: z.string().min(1).default(DEV_SECRET),
  BETTER_AUTH_URL: z.url().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  STORAGE_ENDPOINT: z.string().optional(),
  STORAGE_REGION: z.string().default("auto"),
  STORAGE_BUCKET: z.string().default("greetings"),
  STORAGE_ACCESS_KEY_ID: z.string().default(""),
  STORAGE_SECRET_ACCESS_KEY: z.string().default(""),
  STORAGE_FORCE_PATH_STYLE: bool,
  STORAGE_PUBLIC_BASE_URL: z.string().optional(),

  WHATSAPP_PROVIDER: z.enum(["meta", "console"]).default("console"),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_APP_SECRET: z.string().optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().default("verify-me"),
  WHATSAPP_TEMPLATE_VIDEO: z.string().default("greeting_video"),
  WHATSAPP_TEMPLATE_TEXT: z.string().default("greeting_text"),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().default("en"),
  WHATSAPP_API_VERSION: z.string().default("v22.0"),

  EMAIL_PROVIDER: z.enum(["resend", "console"]).default("console"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Wish o'clock <hello@wishoclock.com>"),

  FFMPEG_PATH: z.string().optional(),

  SEND_HOUR_LOCAL: z.coerce.number().int().min(0).max(23).default(0),
  FREE_VIDEO_CREDITS: z.coerce.number().int().min(0).default(3),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/**
 * Validated environment. Parsed lazily so `next build` works without a full
 * production env, while production boot still fails fast on misconfiguration.
 */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const e = parsed.data;

  // `next build` runs with NODE_ENV=production but has no runtime secrets; enforce at boot instead.
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (e.NODE_ENV === "production" && !isBuildPhase) {
    const problems: string[] = [];
    if (e.BETTER_AUTH_SECRET === DEV_SECRET || e.BETTER_AUTH_SECRET.length < 32)
      problems.push("BETTER_AUTH_SECRET must be set to a random value of 32+ characters");
    if (e.WHATSAPP_PROVIDER === "meta") {
      if (!e.WHATSAPP_PHONE_NUMBER_ID) problems.push("WHATSAPP_PHONE_NUMBER_ID required");
      if (!e.WHATSAPP_ACCESS_TOKEN) problems.push("WHATSAPP_ACCESS_TOKEN required");
      if (!e.WHATSAPP_APP_SECRET) problems.push("WHATSAPP_APP_SECRET required");
    }
    if (e.EMAIL_PROVIDER === "resend" && !e.RESEND_API_KEY)
      problems.push("RESEND_API_KEY required");
    if (problems.length) {
      throw new Error(`Production configuration errors:\n  ${problems.join("\n  ")}`);
    }
  }

  cached = e;
  return e;
}

export const isProd = () => env().NODE_ENV === "production";
