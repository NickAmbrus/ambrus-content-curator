/**
 * Digest scheduling in the reader's own timezone, without any date library.
 * Weekdays are ISO numbers: 1 Monday .. 7 Sunday.
 */

export interface ScheduleRule {
  /** "HH:MM" or "HH:MM:SS" in the reader's timezone. */
  localTime: string;
  weekdays: readonly number[];
}

export interface Slot {
  /** "YYYY-MM-DD" in the reader's timezone. */
  localDate: string;
  /** "HH:MM" */
  slotTime: string;
  dueAt: Date;
}

/** Digests that could not be delivered within this time are skipped. */
export const MAX_LATE_MS = 3 * 60 * 60 * 1000;

export function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function parseLocalTime(s: string): { hour: number; minute: number } | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

const pad = (n: number) => String(n).padStart(2, "0");

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function localParts(date: Date, tz: string): LocalParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p: Record<string, number> = {};
  for (const part of fmt.formatToParts(date)) if (part.type !== "literal") p[part.type] = Number(part.value);
  return { year: p.year, month: p.month, day: p.day, hour: p.hour, minute: p.minute, second: p.second };
}

export function localDateString(date: Date, tz: string): string {
  const p = localParts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** ISO weekday (1 Monday .. 7 Sunday) of a calendar date. */
export function isoWeekday(year: number, month: number, day: number): number {
  const d = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return d === 0 ? 7 : d;
}

/**
 * The instant at which a wall clock in `tz` shows the given local time.
 * A time skipped by a clock change resolves to the moment just after the gap.
 * A time that happens twice resolves to one of the two (digests are keyed by
 * local date and time, so it can never be delivered twice).
 */
export function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, tz: string): Date {
  const wanted = Date.UTC(year, month - 1, day, hour, minute, 0);
  const offsetAt = (t: number) => {
    const p = localParts(new Date(t), tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  let t = wanted - offsetAt(wanted);
  const second = wanted - offsetAt(t);
  if (second !== t) {
    // Around a clock change the two guesses differ. Prefer the earlier one that
    // really shows the wanted time; otherwise take the later one (after a gap).
    const lo = Math.min(t, second);
    const hi = Math.max(t, second);
    const showsWanted = (x: number) => x + offsetAt(x) === wanted;
    t = showsWanted(lo) ? lo : hi;
  }
  return new Date(t);
}

function addDays(year: number, month: number, day: number, n: number) {
  const d = new Date(Date.UTC(year, month - 1, day + n));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function occurrence(rule: ScheduleRule, tz: string, base: LocalParts, dayOffset: number): Slot | null {
  const time = parseLocalTime(rule.localTime);
  if (!time) return null;
  const d = addDays(base.year, base.month, base.day, dayOffset);
  if (!rule.weekdays.includes(isoWeekday(d.year, d.month, d.day))) return null;
  return {
    localDate: `${d.year}-${pad(d.month)}-${pad(d.day)}`,
    slotTime: `${pad(time.hour)}:${pad(time.minute)}`,
    dueAt: zonedTimeToUtc(d.year, d.month, d.day, time.hour, time.minute, tz),
  };
}

/** The first scheduled moment strictly after `after`. Null when the rule can never fire. */
export function nextDue(rule: ScheduleRule, tz: string, after: Date): Date | null {
  const base = localParts(after, tz);
  for (let i = 0; i <= 8; i++) {
    const slot = occurrence(rule, tz, base, i);
    if (slot && slot.dueAt.getTime() > after.getTime()) return slot.dueAt;
  }
  return null;
}

/**
 * When a time that was just saved should first fire. Someone who types the
 * current minute means "now", so a moment that passed less than `graceMs` ago
 * still counts and is picked up by the next delivery run.
 */
export function firstDue(rule: ScheduleRule, tz: string, now: Date, graceMs: number = 3 * 60 * 1000): Date | null {
  const slot = currentSlot(rule, tz, now);
  if (slot && now.getTime() - slot.dueAt.getTime() <= graceMs) return slot.dueAt;
  return nextDue(rule, tz, now);
}

/** The most recent scheduled moment at or before `now` (within the last week). */
export function currentSlot(rule: ScheduleRule, tz: string, now: Date): Slot | null {
  const base = localParts(now, tz);
  for (let i = 1; i >= -8; i--) {
    const slot = occurrence(rule, tz, base, i);
    if (slot && slot.dueAt.getTime() <= now.getTime()) return slot;
  }
  return null;
}

export function isTooLate(dueAt: Date, now: Date, maxLateMs: number = MAX_LATE_MS): boolean {
  return now.getTime() - dueAt.getTime() > maxLateMs;
}

/** "18:00" in a form people read, in their own locale style. */
export function formatSlotTime(slotTime: string): string {
  const t = parseLocalTime(slotTime);
  return t ? `${pad(t.hour)}:${pad(t.minute)}` : slotTime;
}
