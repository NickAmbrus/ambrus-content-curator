import { describe, expect, it } from "vitest";
import {
  firstDue,
  currentSlot,
  isTooLate,
  isValidTimeZone,
  isoWeekday,
  localDateString,
  nextDue,
  parseLocalTime,
  zonedTimeToUtc,
} from "@/core/schedule";

const everyDay = [1, 2, 3, 4, 5, 6, 7];
const iso = (d: Date | null) => d?.toISOString();

describe("scheduling", () => {
  it("validates timezones and times", () => {
    expect(isValidTimeZone("Europe/Budapest")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(parseLocalTime("18:00")).toEqual({ hour: 18, minute: 0 });
    expect(parseLocalTime("07:30:00")).toEqual({ hour: 7, minute: 30 });
    expect(parseLocalTime("24:00")).toBeNull();
    expect(parseLocalTime("7pm")).toBeNull();
  });

  it("knows weekdays", () => {
    expect(isoWeekday(2026, 12, 12)).toBe(6); // Saturday
    expect(isoWeekday(2026, 12, 13)).toBe(7); // Sunday
    expect(isoWeekday(2026, 12, 14)).toBe(1); // Monday
  });

  it("converts local time to the right instant in winter and summer", () => {
    expect(iso(zonedTimeToUtc(2026, 12, 12, 18, 0, "Europe/Budapest"))).toBe("2026-12-12T17:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 7, 1, 18, 0, "Europe/Budapest"))).toBe("2026-07-01T16:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 12, 12, 7, 0, "America/Los_Angeles"))).toBe("2026-12-12T15:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 12, 12, 9, 30, "Asia/Kolkata"))).toBe("2026-12-12T04:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 12, 12, 0, 0, "UTC"))).toBe("2026-12-12T00:00:00.000Z");
  });

  it("finds the next digest later today or tomorrow", () => {
    const rule = { localTime: "18:00", weekdays: everyDay };
    expect(iso(nextDue(rule, "Europe/Budapest", new Date("2026-12-12T10:00:00Z")))).toBe("2026-12-12T17:00:00.000Z");
    expect(iso(nextDue(rule, "Europe/Budapest", new Date("2026-12-12T17:00:00Z")))).toBe("2026-12-13T17:00:00.000Z");
    expect(iso(nextDue(rule, "Europe/Budapest", new Date("2026-12-12T16:59:59Z")))).toBe("2026-12-12T17:00:00.000Z");
  });

  it("respects chosen weekdays", () => {
    const weekdaysOnly = { localTime: "07:00", weekdays: [1, 2, 3, 4, 5] };
    // Saturday 12 Dec 2026 -> Monday 14 Dec
    expect(iso(nextDue(weekdaysOnly, "Europe/London", new Date("2026-12-12T08:00:00Z")))).toBe("2026-12-14T07:00:00.000Z");
    expect(nextDue({ localTime: "07:00", weekdays: [] }, "Europe/London", new Date())).toBeNull();
  });

  it("uses the reader's local calendar day, even far from UTC", () => {
    // 23:30 UTC on the 12th is already the 13th in Auckland.
    const now = new Date("2026-12-12T23:30:00Z");
    expect(localDateString(now, "Pacific/Auckland")).toBe("2026-12-13");
    const slot = currentSlot({ localTime: "08:00", weekdays: everyDay }, "Pacific/Auckland", now);
    expect(slot?.localDate).toBe("2026-12-13");
    expect(slot?.slotTime).toBe("08:00");
    expect(iso(slot!.dueAt)).toBe("2026-12-12T19:00:00.000Z");
  });

  it("finds the slot that is due now and gives it a stable key", () => {
    const rule = { localTime: "18:00", weekdays: everyDay };
    const a = currentSlot(rule, "Europe/Budapest", new Date("2026-12-12T17:00:00Z"));
    const b = currentSlot(rule, "Europe/Budapest", new Date("2026-12-12T17:04:59Z"));
    expect(a).toEqual(b);
    expect(a).toMatchObject({ localDate: "2026-12-12", slotTime: "18:00" });
    const before = currentSlot(rule, "Europe/Budapest", new Date("2026-12-12T16:59:00Z"));
    expect(before?.localDate).toBe("2026-12-11");
  });

  it("skips digests that are more than three hours late", () => {
    const due = new Date("2026-12-12T17:00:00Z");
    expect(isTooLate(due, new Date("2026-12-12T19:59:00Z"))).toBe(false);
    expect(isTooLate(due, new Date("2026-12-12T20:00:01Z"))).toBe(true);
  });

  it("keeps one digest per day across the spring clock change", () => {
    // Europe: clocks jump from 02:00 to 03:00 on 28 March 2027.
    const rule = { localTime: "02:30", weekdays: everyDay };
    const due = nextDue(rule, "Europe/Budapest", new Date("2027-03-27T12:00:00Z"))!;
    expect(due.getTime()).toBeGreaterThan(new Date("2027-03-28T00:59:59Z").getTime());
    expect(due.getTime()).toBeLessThan(new Date("2027-03-28T02:00:00Z").getTime());
    const after = nextDue(rule, "Europe/Budapest", due)!;
    expect(iso(after)).toBe("2027-03-29T00:30:00.000Z");
  });

  it("keeps one digest per day across the autumn clock change", () => {
    // Europe: clocks go back from 03:00 to 02:00 on 31 October 2027, so 02:30 happens twice.
    const rule = { localTime: "02:30", weekdays: everyDay };
    const first = nextDue(rule, "Europe/Budapest", new Date("2027-10-30T12:00:00Z"))!;
    const slot = currentSlot(rule, "Europe/Budapest", new Date(first.getTime() + 60_000))!;
    expect(slot.localDate).toBe("2027-10-31");
    const next = nextDue(rule, "Europe/Budapest", new Date("2027-10-31T02:00:00Z"))!;
    expect(iso(next)).toBe("2027-11-01T01:30:00.000Z");
  });

  it("moves a normal evening digest by one hour in UTC when the clocks change", () => {
    const rule = { localTime: "18:00", weekdays: everyDay };
    expect(iso(nextDue(rule, "America/New_York", new Date("2027-03-13T12:00:00Z")))).toBe("2027-03-13T23:00:00.000Z");
    expect(iso(nextDue(rule, "America/New_York", new Date("2027-03-14T12:00:00Z")))).toBe("2027-03-14T22:00:00.000Z");
  });
});

describe("firstDue", () => {
  const rule = { localTime: "10:47", weekdays: [1, 2, 3, 4, 5, 6, 7] };
  const tz = "Europe/Budapest";

  it("treats the minute that is just passing as now", () => {
    // 10:47:40 in Budapest (UTC+1 in December)
    const now = new Date("2026-12-13T09:47:40Z");
    expect(firstDue(rule, tz, now)?.toISOString()).toBe("2026-12-13T09:47:00.000Z");
  });

  it("moves to the next day once the time is clearly over", () => {
    const now = new Date("2026-12-13T09:55:00Z");
    expect(firstDue(rule, tz, now)?.toISOString()).toBe("2026-12-14T09:47:00.000Z");
  });

  it("keeps a time later today", () => {
    const now = new Date("2026-12-13T08:00:00Z");
    expect(firstDue(rule, tz, now)?.toISOString()).toBe("2026-12-13T09:47:00.000Z");
  });
});
