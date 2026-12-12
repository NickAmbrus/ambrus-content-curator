import { assert, assertEquals } from "jsr:@std/assert@1";
import { backoffDelayMs, DAY_MS, HOUR_MS, isStale, MINUTE_MS, nextFetchDelayMs } from "./schedule.ts";

const NOW = Date.parse("2026-12-12T12:00:00Z");
const mid = () => 0.5; // no jitter

Deno.test("nextFetchDelayMs: newest upload under 3 days old gives 3 hours", () => {
  assertEquals(nextFetchDelayMs(NOW - 1 * HOUR_MS, NOW, mid), 3 * HOUR_MS);
  assertEquals(nextFetchDelayMs(NOW - (3 * DAY_MS - 1), NOW, mid), 3 * HOUR_MS);
});

Deno.test("nextFetchDelayMs: between 3 and 14 days gives 6 hours", () => {
  assertEquals(nextFetchDelayMs(NOW - 3 * DAY_MS, NOW, mid), 6 * HOUR_MS);
  assertEquals(nextFetchDelayMs(NOW - (14 * DAY_MS - 1), NOW, mid), 6 * HOUR_MS);
});

Deno.test("nextFetchDelayMs: 14 days or more, or an empty feed, gives 12 hours", () => {
  assertEquals(nextFetchDelayMs(NOW - 14 * DAY_MS, NOW, mid), 12 * HOUR_MS);
  assertEquals(nextFetchDelayMs(NOW - 400 * DAY_MS, NOW, mid), 12 * HOUR_MS);
  assertEquals(nextFetchDelayMs(null, NOW, mid), 12 * HOUR_MS);
});

Deno.test("nextFetchDelayMs: a premiere dated in the future counts as fresh", () => {
  assertEquals(nextFetchDelayMs(NOW + 2 * DAY_MS, NOW, mid), 3 * HOUR_MS);
});

Deno.test("nextFetchDelayMs: jitter stays within plus or minus 10 percent", () => {
  assertEquals(nextFetchDelayMs(NOW, NOW, () => 0), Math.round(3 * HOUR_MS * 0.9));
  assertEquals(nextFetchDelayMs(NOW, NOW, () => 1), Math.round(3 * HOUR_MS * 1.1));
  for (let i = 0; i < 500; i++) {
    const d = nextFetchDelayMs(NOW - 5 * DAY_MS, NOW);
    assert(d >= 6 * HOUR_MS * 0.9 && d <= 6 * HOUR_MS * 1.1, `out of range: ${d}`);
  }
});

Deno.test("backoffDelayMs doubles from 30 minutes and stops at 12 hours", () => {
  assertEquals(
    [0, 1, 2, 3, 4, 5, 6, 20].map(backoffDelayMs),
    [30 * MINUTE_MS, HOUR_MS, 2 * HOUR_MS, 4 * HOUR_MS, 8 * HOUR_MS, 12 * HOUR_MS, 12 * HOUR_MS, 12 * HOUR_MS],
  );
});

Deno.test("backoffDelayMs copes with odd input", () => {
  assertEquals(backoffDelayMs(-3), 30 * MINUTE_MS);
  assertEquals(backoffDelayMs(1.9), HOUR_MS);
  assertEquals(backoffDelayMs(100_000), 12 * HOUR_MS);
});

Deno.test("isStale: missing, unreadable or old timestamps are stale", () => {
  assertEquals(isStale(null, NOW, DAY_MS), true);
  assertEquals(isStale(undefined, NOW, DAY_MS), true);
  assertEquals(isStale("not a date", NOW, DAY_MS), true);
  assertEquals(isStale(new Date(NOW - DAY_MS).toISOString(), NOW, DAY_MS), true);
  assertEquals(isStale(new Date(NOW - DAY_MS + 1000).toISOString(), NOW, DAY_MS), false);
});
