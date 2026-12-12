// When to look at a channel feed again. Pure: no network, no environment.

export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/**
 * Delay until the next check after a successful fetch.
 * Newest upload under 3 days old: 3 h. Under 14 days: 6 h. Otherwise
 * (or an empty feed): 12 h. Then +/-10% jitter so channels spread out.
 * `rand` returns a number in [0, 1).
 */
export function nextFetchDelayMs(
  newestPublishedMs: number | null,
  nowMs: number,
  rand: () => number = Math.random,
): number {
  let base = 12 * HOUR_MS;
  if (newestPublishedMs !== null) {
    const age = nowMs - newestPublishedMs;
    if (age < 3 * DAY_MS) base = 3 * HOUR_MS;
    else if (age < 14 * DAY_MS) base = 6 * HOUR_MS;
  }
  const jitter = 1 + (rand() * 2 - 1) * 0.1;
  return Math.round(base * jitter);
}

/**
 * Delay after a failed fetch: 30 min doubled for every failure that came
 * before this one, capped at 12 h. So 30 min, 1 h, 2 h, 4 h, 8 h, 12 h, 12 h...
 */
export function backoffDelayMs(previousFailCount: number): number {
  const n = Math.max(0, Math.min(30, Math.floor(previousFailCount)));
  return Math.min(12 * HOUR_MS, 30 * MINUTE_MS * 2 ** n);
}

/** True when a `fetched_at` style timestamp is missing or older than `maxAgeMs`. */
export function isStale(iso: string | null | undefined, nowMs: number, maxAgeMs: number): boolean {
  if (!iso) return true;
  const t = Date.parse(iso);
  return !Number.isFinite(t) || nowMs - t >= maxAgeMs;
}
