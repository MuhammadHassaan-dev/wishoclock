import { describe, expect, it } from "vitest";
import {
  isLeapYear,
  isTodayInZone,
  milestoneNumber,
  nextOccurrence,
  occurrenceForYear,
  reminderTimes,
  resolveCalendarDay,
} from "./scheduling";

const utc = (s: string) => new Date(s);

describe("nextOccurrence", () => {
  it("schedules at local midnight in the recipient's zone (Asia/Karachi = UTC+5)", () => {
    const occ = nextOccurrence(
      { month: 3, day: 14, timezone: "Asia/Karachi" },
      { now: utc("2026-01-10T12:00:00Z") },
    );
    // 00:00 PKT on 14 Mar = 19:00 UTC on 13 Mar
    expect(occ.sendAt.toISOString()).toBe("2026-03-13T19:00:00.000Z");
    expect(occ.occurrenceYear).toBe(2026);
    expect(occ.localDate).toBe("2026-03-14");
  });

  it("uses the sender-independent zone west of UTC (America/New_York)", () => {
    const occ = nextOccurrence(
      { month: 7, day: 4, timezone: "America/New_York" },
      { now: utc("2026-01-01T00:00:00Z") },
    );
    // EDT in July = UTC-4 → 04:00Z
    expect(occ.sendAt.toISOString()).toBe("2026-07-04T04:00:00.000Z");
  });

  it("rolls to next year when this year's midnight has already passed", () => {
    const occ = nextOccurrence(
      { month: 3, day: 14, timezone: "Asia/Karachi" },
      { now: utc("2026-03-13T19:00:01Z") }, // one second after midnight PKT
    );
    expect(occ.occurrenceYear).toBe(2027);
  });

  it("treats exactly-now as due today", () => {
    const occ = nextOccurrence(
      { month: 3, day: 14, timezone: "Asia/Karachi" },
      { now: utc("2026-03-13T19:00:00Z") },
    );
    expect(occ.occurrenceYear).toBe(2026);
  });

  it("handles the local date already being tomorrow east of UTC", () => {
    // 23:30 UTC on 31 Dec = 04:30 on 1 Jan in Karachi → Jan 1 already started; next Jan 1 is next year
    const occ = nextOccurrence(
      { month: 1, day: 1, timezone: "Asia/Karachi" },
      { now: utc("2025-12-31T23:30:00Z") },
    );
    expect(occ.occurrenceYear).toBe(2027);
  });

  it("respects a custom send hour", () => {
    const occ = nextOccurrence(
      { month: 5, day: 1, timezone: "Europe/London" },
      { now: utc("2026-01-01T00:00:00Z"), sendHour: 9 },
    );
    // BST in May = UTC+1 → 09:00 local = 08:00Z
    expect(occ.sendAt.toISOString()).toBe("2026-05-01T08:00:00.000Z");
  });
});

describe("leap day handling", () => {
  it("identifies leap years", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
  });

  it("falls back to Feb 28 in non-leap years by default", () => {
    expect(resolveCalendarDay(2026, 2, 29)).toEqual({ month: 2, day: 28 });
    expect(resolveCalendarDay(2028, 2, 29)).toEqual({ month: 2, day: 29 });
    expect(resolveCalendarDay(2026, 2, 29, "mar1")).toEqual({ month: 3, day: 1 });
  });

  it("schedules a Feb 29 birthday on Feb 28 in 2026 and Feb 29 in 2028", () => {
    const a = occurrenceForYear({ month: 2, day: 29, timezone: "UTC" }, 2026);
    expect(a.localDate).toBe("2026-02-28");
    const b = occurrenceForYear({ month: 2, day: 29, timezone: "UTC" }, 2028);
    expect(b.localDate).toBe("2028-02-29");
  });
});

describe("DST edge cases", () => {
  it("shifts forward when local midnight does not exist (America/Santiago spring forward)", () => {
    // Chile's DST starts at 24:00 on the first Saturday of September: 00:00 → 01:00.
    // 2026-09-06 is the Sunday whose midnight is skipped.
    const occ = occurrenceForYear({ month: 9, day: 6, timezone: "America/Santiago" }, 2026);
    // Must still be a valid instant on the right local date, not an error.
    expect(occ.localDate).toBe("2026-09-06");
    expect(Number.isNaN(occ.sendAt.getTime())).toBe(false);
  });

  it("produces different UTC offsets across DST for the same zone", () => {
    const winter = occurrenceForYear({ month: 1, day: 15, timezone: "Europe/Berlin" }, 2026);
    const summer = occurrenceForYear({ month: 7, day: 15, timezone: "Europe/Berlin" }, 2026);
    expect(winter.sendAt.toISOString()).toBe("2026-01-14T23:00:00.000Z"); // CET
    expect(summer.sendAt.toISOString()).toBe("2026-07-14T22:00:00.000Z"); // CEST
  });
});

describe("isTodayInZone", () => {
  it("is true during the whole local day", () => {
    const input = { month: 3, day: 14, timezone: "Asia/Karachi" };
    expect(isTodayInZone(input, utc("2026-03-13T19:00:00Z"))).toBe(true); // 00:00 PKT
    expect(isTodayInZone(input, utc("2026-03-14T18:59:59Z"))).toBe(true); // 23:59 PKT
    expect(isTodayInZone(input, utc("2026-03-14T19:00:00Z"))).toBe(false); // 00:00 PKT next day
  });
});

describe("reminders", () => {
  it("computes 7/3/1-day reminders at 09:00 in the sender's zone", () => {
    const occ = occurrenceForYear({ month: 3, day: 14, timezone: "Asia/Karachi" }, 2026);
    const r = reminderTimes(occ, "Europe/London");
    expect(r["7d"].toISOString()).toBe("2026-03-07T09:00:00.000Z"); // GMT
    expect(r["3d"].toISOString()).toBe("2026-03-11T09:00:00.000Z");
    expect(r["1d"].toISOString()).toBe("2026-03-13T09:00:00.000Z");
  });
});

describe("milestoneNumber", () => {
  it("returns years since original year", () => {
    expect(milestoneNumber(1996, 2026)).toBe(30);
    expect(milestoneNumber(null, 2026)).toBeNull();
    expect(milestoneNumber(2026, 2026)).toBeNull();
  });
});
