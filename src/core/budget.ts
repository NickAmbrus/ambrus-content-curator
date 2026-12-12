/** The most seconds one report from a device may add. Mirrors add_usage() in the database. */
export const MAX_SECONDS_PER_FLUSH = 75;
/** How often the page reports foreground time. */
export const FLUSH_INTERVAL_SECONDS = 30;

export interface BudgetState {
  limited: boolean;
  limitSeconds: number | null;
  usedSeconds: number;
  remainingSeconds: number | null;
  exhausted: boolean;
}

/** dailyMinutes null means the person set no limit. */
export function budgetState(dailyMinutes: number | null, usedSeconds: number): BudgetState {
  const used = Math.max(0, Math.floor(usedSeconds));
  if (dailyMinutes == null) {
    return { limited: false, limitSeconds: null, usedSeconds: used, remainingSeconds: null, exhausted: false };
  }
  const limit = Math.max(0, Math.floor(dailyMinutes * 60));
  const remaining = Math.max(0, limit - used);
  return { limited: true, limitSeconds: limit, usedSeconds: used, remainingSeconds: remaining, exhausted: remaining === 0 };
}

/**
 * How many reported seconds the server accepts. A device can never add more
 * time than has really passed since its previous report.
 */
export function clampFlush(reportedSeconds: number, secondsSinceLastFlush: number | null): number {
  let s = Number.isFinite(reportedSeconds) ? Math.floor(reportedSeconds) : 0;
  s = Math.max(0, Math.min(s, MAX_SECONDS_PER_FLUSH));
  if (secondsSinceLastFlush != null) s = Math.min(s, Math.ceil(Math.max(0, secondsSinceLastFlush)) + 2);
  return s;
}

/** The next page and the player stay closed once today's time is used up. */
export function canContinue(state: BudgetState): boolean {
  return !state.exhausted;
}

export function formatMinutes(seconds: number): string {
  const m = Math.ceil(seconds / 60);
  return m === 1 ? "1 minute" : `${m} minutes`;
}
