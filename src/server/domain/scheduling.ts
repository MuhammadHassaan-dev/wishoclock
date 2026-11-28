import { DateTime } from "luxon";

/**
 * Pure scheduling logic. No I/O, fully unit-tested.
 *
 * Rules:
 *  - A greeting is delivered at `sendHour:00` local time (default 00:00) in the
 *    recipient's IANA time zone, on the event's month/day.
 *  - Feb 29 events fall back to Feb 28 in non-leap years.
 *  - Non-existent local times (DST gaps) are shifted forward by Luxon.
 */

export type LeapDayPolicy = "feb28" | "mar1";

export type OccurrenceInput = {
  month: number; // 1-12
  day: number; // 1-31
  timezone: string; // IANA
};

export type Occurrence = {
  /** UTC instant the greeting should go out. */
  sendAt: Date;
  /** Calendar year of this occurrence in the recipient's zone. */
  occurrenceYear: number;
  /** ISO local date (YYYY-MM-DD) in the recipient's zone. */
  localDate: string;
};

export type OccurrenceOptions = {
  now?: Date;
  sendHour?: number;
  sendMinute?: number;
  leapDayPolicy?: LeapDayPolicy;
};

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Resolves a (year, month, day) to a real calendar date applying the leap-day policy. */
export function resolveCalendarDay(
  year: number,
  month: number,
  day: number,
  policy: LeapDayPolicy = "feb28",
): { month: number; day: number } {
  if (month === 2 && day === 29 && !isLeapYear(year)) {
    return policy === "mar1" ? { month: 3, day: 1 } : { month: 2, day: 28 };
  }
  return { month, day };
}

/** Local send instant for a specific year. */
export function occurrenceForYear(
  input: OccurrenceInput,
  year: number,
  opts: OccurrenceOptions = {},
): Occurrence {
  const { sendHour = 0, sendMinute = 0, leapDayPolicy = "feb28" } = opts;
  const { month, day } = resolveCalendarDay(year, input.month, input.day, leapDayPolicy);
  const dt = DateTime.fromObject(
    { year, month, day, hour: sendHour, minute: sendMinute, second: 0, millisecond: 0 },
    { zone: input.timezone },
  );
  if (!dt.isValid) {
    throw new Error(`Invalid occurrence: ${dt.invalidExplanation ?? dt.invalidReason}`);
  }
  return {
    sendAt: dt.toUTC().toJSDate(),
    occurrenceYear: year,
    localDate: dt.toISODate() as string,
  };
}

/**
 * Next occurrence strictly after `now` (or exactly at `now`).
 * If today's local date matches but the send time already passed, returns next year.
 */
export function nextOccurrence(input: OccurrenceInput, opts: OccurrenceOptions = {}): Occurrence {
  const now = opts.now ?? new Date();
  const nowLocal = DateTime.fromJSDate(now, { zone: input.timezone });
  if (!nowLocal.isValid) throw new Error(`Invalid time zone: ${input.timezone}`);

  for (const year of [nowLocal.year, nowLocal.year + 1, nowLocal.year + 2]) {
    const occ = occurrenceForYear(input, year, opts);
    if (occ.sendAt.getTime() >= now.getTime()) return occ;
  }
  // Unreachable in practice; guards against pathological inputs.
  throw new Error("Could not compute next occurrence");
}

/** True when it is currently the event's date in the recipient's zone. */
export function isTodayInZone(input: OccurrenceInput, now: Date = new Date()): boolean {
  const nowLocal = DateTime.fromJSDate(now, { zone: input.timezone });
  const { month, day } = resolveCalendarDay(nowLocal.year, input.month, input.day);
  return nowLocal.month === month && nowLocal.day === day;
}

/** Years since the original event (age / anniversary number) for a given occurrence year. */
export function milestoneNumber(originalYear: number | null | undefined, occurrenceYear: number) {
  if (!originalYear) return null;
  const n = occurrenceYear - originalYear;
  return n > 0 ? n : null;
}

export const REMINDER_OFFSETS = { "7d": 7, "3d": 3, "1d": 1 } as const;
export type ReminderKind = keyof typeof REMINDER_OFFSETS;

/**
 * When to nudge the *sender*: N days before the local occurrence date, at
 * 09:00 in the sender's own time zone.
 */
export function reminderTimes(
  occurrence: Occurrence,
  senderTimezone: string,
  reminderHour = 9,
): Record<ReminderKind, Date> {
  const occDate = DateTime.fromISO(occurrence.localDate, { zone: senderTimezone });
  const out = {} as Record<ReminderKind, Date>;
  for (const [kind, days] of Object.entries(REMINDER_OFFSETS) as [ReminderKind, number][]) {
    out[kind] = occDate
      .minus({ days })
      .set({ hour: reminderHour, minute: 0, second: 0, millisecond: 0 })
      .toUTC()
      .toJSDate();
  }
  return out;
}

/** Human-readable local time for UI/logging, e.g. "Sat, 14 Mar 2026, 00:00 PKT". */
export function formatInZone(date: Date, timezone: string): string {
  return DateTime.fromJSDate(date, { zone: timezone }).toFormat("ccc, d LLL yyyy, HH:mm ZZZZ");
}
