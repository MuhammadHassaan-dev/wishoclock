export const siteConfig = {
  name: "Wish o'clock",
  /** Technical handle: domain, social handles, email local-part. */
  handle: "wishoclock",
  domain: "wishoclock.com",
  tagline: "Be the first to wish them",
  description:
    "Wish o'clock delivers your personal video greetings for birthdays, anniversaries and work anniversaries on WhatsApp and email at midnight in the recipient's own time zone.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  locale: "en_US",
  twitter: "@wishoclock",
  keywords: [
    "wish o'clock",
    "birthday reminder app",
    "video greeting",
    "WhatsApp birthday wish",
    "anniversary reminder",
    "work anniversary greeting",
    "scheduled greetings",
    "never forget birthdays",
  ],
} as const;
