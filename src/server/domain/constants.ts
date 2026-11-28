import type { EventType, Relationship } from "@/server/db/schema";

export const RELATIONSHIPS: { value: Relationship; label: string }[] = [
  { value: "partner", label: "Partner" },
  { value: "spouse", label: "Spouse" },
  { value: "parent", label: "Parent" },
  { value: "child", label: "Child" },
  { value: "sibling", label: "Sibling" },
  { value: "friend", label: "Friend" },
  { value: "colleague", label: "Colleague" },
  { value: "manager", label: "Manager" },
  { value: "employee", label: "Employee" },
  { value: "client", label: "Client" },
  { value: "other", label: "Other" },
];

export const EVENT_TYPES: { value: EventType; label: string; emoji: string }[] = [
  { value: "birthday", label: "Birthday", emoji: "🎂" },
  { value: "anniversary", label: "Anniversary", emoji: "💍" },
  { value: "work_anniversary", label: "Work anniversary", emoji: "🏆" },
  { value: "graduation", label: "Graduation", emoji: "🎓" },
  { value: "new_baby", label: "New baby", emoji: "🍼" },
  { value: "custom", label: "Custom", emoji: "✨" },
];

export function occasionLabel(type: EventType, customLabel?: string | null): string {
  if (type === "custom" && customLabel) return customLabel;
  return EVENT_TYPES.find((t) => t.value === type)?.label ?? "Special day";
}

/** Headline used in notifications, e.g. "Happy Birthday" / "Happy Anniversary". */
export function occasionHeadline(type: EventType, customLabel?: string | null): string {
  switch (type) {
    case "birthday":
      return "Happy Birthday";
    case "anniversary":
      return "Happy Anniversary";
    case "work_anniversary":
      return "Happy Work Anniversary";
    case "graduation":
      return "Congratulations, Graduate";
    case "new_baby":
      return "Congratulations on the new arrival";
    default:
      return customLabel ? `Happy ${customLabel}` : "Thinking of you";
  }
}

export const LIMITS = {
  maxUploadBytes: 200 * 1024 * 1024, // raw upload
  maxVideoDurationSec: 90,
  whatsappMaxVideoBytes: 16 * 1024 * 1024,
  maxMessageChars: 1000,
  allowedVideoMime: ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v", "video/3gpp"],
} as const;

export const UNLIMITED_PLANS = new Set(["plus", "teams"]);

/** IANA zones supported by the runtime; cached once. */
let tzCache: string[] | undefined;
export function supportedTimezones(): string[] {
  if (!tzCache) {
    const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
    tzCache = intl.supportedValuesOf ? intl.supportedValuesOf("timeZone") : ["UTC"];
  }
  return tzCache;
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
