import type { EventDto } from "./types";
import { EVENT_TYPES } from "@/server/domain/constants";

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function occasionLabel(ev: Pick<EventDto, "type" | "customLabel">) {
  if (ev.type === "custom" && ev.customLabel) return ev.customLabel;
  return EVENT_TYPES.find((t) => t.value === ev.type)?.label ?? "Special day";
}

export function occasionEmoji(type: EventDto["type"]) {
  return EVENT_TYPES.find((t) => t.value === type)?.emoji ?? "✨";
}

export function possessive(name: string) {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

/** "Sat, 14 Mar" style date for an ISO instant, in a given zone. */
export function formatDay(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone,
  }).format(new Date(iso));
}

/** Whole days from now until the given instant (floor on calendar days, local). */
export function daysUntil(iso: string) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const target = new Date(iso);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

export function relativeDays(iso: string) {
  const d = daysUntil(iso);
  if (d <= 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d < 7) return `In ${d} days`;
  if (d < 30) return `In ${Math.round(d / 7)} week${d >= 14 ? "s" : ""}`;
  if (d < 365) return `In ${Math.round(d / 30)} month${d >= 60 ? "s" : ""}`;
  return "Next year";
}

export function milestone(ev: Pick<EventDto, "year" | "nextOccurrenceYear" | "type">) {
  if (!ev.year || !ev.nextOccurrenceYear) return null;
  const n = ev.nextOccurrenceYear - ev.year;
  if (n <= 0) return null;
  if (ev.type === "birthday") return `turning ${n}`;
  return `${n} years`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function browserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function formatSeconds(s: number) {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}
