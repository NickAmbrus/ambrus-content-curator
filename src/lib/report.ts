import { localDateString, localParts } from "@/core/schedule";
import type { Db } from "./supabase/server";

export interface MonthReport {
  /** Seconds spent in digests and videos this calendar month, in the reader's timezone. */
  totalSeconds: number;
  /** Stretches of use this month that lasted half a minute or more. */
  sittings: number;
  /** The hour of day (0 to 23) at which most sittings began. Null with fewer than two sittings. */
  usualHour: number | null;
  /** The middle length of a sitting, in seconds. Null with fewer than two sittings. */
  medianSeconds: number | null;
}

/** The pure part: turn stored rows into the report. */
export function summarizeMonth(
  days: readonly { local_date: string; seconds: number }[],
  sessions: readonly { started_at: string; seconds: number }[],
  tz: string,
  now: Date,
): MonthReport {
  const month = localDateString(now, tz).slice(0, 7);
  const totalSeconds = days.filter((d) => d.local_date.startsWith(month)).reduce((sum, d) => sum + d.seconds, 0);
  const mine = sessions.filter((s) => s.seconds >= 30 && localDateString(new Date(s.started_at), tz).startsWith(month));
  if (mine.length < 2) return { totalSeconds, sittings: mine.length, usualHour: null, medianSeconds: null };

  const hours = new Map<number, number>();
  for (const s of mine) {
    const h = localParts(new Date(s.started_at), tz).hour;
    hours.set(h, (hours.get(h) ?? 0) + 1);
  }
  const usualHour = [...hours.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  const lengths = mine.map((s) => s.seconds).sort((a, b) => a - b);
  const mid = Math.floor(lengths.length / 2);
  const medianSeconds = lengths.length % 2 ? lengths[mid] : Math.round((lengths[mid - 1] + lengths[mid]) / 2);
  return { totalSeconds, sittings: mine.length, usualHour, medianSeconds };
}

export async function monthReport(admin: Db, userId: string, tz: string, now: Date = new Date()): Promise<MonthReport> {
  const since = new Date(now.getTime() - 32 * 24 * 3600_000);
  const [{ data: days }, { data: sessions }] = await Promise.all([
    admin.from("usage_days").select("local_date, seconds").eq("user_id", userId).gte("local_date", since.toISOString().slice(0, 10)),
    admin.from("usage_sessions").select("started_at, seconds").eq("user_id", userId).gte("started_at", since.toISOString()).limit(2000),
  ]);
  return summarizeMonth(days ?? [], sessions ?? [], tz, now);
}

/** "3 hours 20 minutes", "45 minutes", "less than a minute". */
export function spokenDuration(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 1) return "less than a minute";
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const hours = h === 0 ? "" : h === 1 ? "1 hour" : `${h} hours`;
  const minutes = rest === 0 ? "" : rest === 1 ? "1 minute" : `${rest} minutes`;
  return [hours, minutes].filter(Boolean).join(" ");
}
