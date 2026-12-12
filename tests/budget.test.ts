import { describe, expect, it } from "vitest";
import { budgetState, canContinue, clampFlush, formatMinutes, MAX_SECONDS_PER_FLUSH } from "@/core/budget";

describe("daily time limit", () => {
  it("is unlimited when no limit is set", () => {
    const s = budgetState(null, 99999);
    expect(s.limited).toBe(false);
    expect(s.exhausted).toBe(false);
    expect(canContinue(s)).toBe(true);
  });

  it("counts down and closes at zero", () => {
    expect(budgetState(30, 0).remainingSeconds).toBe(1800);
    expect(budgetState(30, 1799)).toMatchObject({ remainingSeconds: 1, exhausted: false });
    const done = budgetState(30, 1800);
    expect(done).toMatchObject({ remainingSeconds: 0, exhausted: true });
    expect(canContinue(done)).toBe(false);
    expect(budgetState(30, 5000).remainingSeconds).toBe(0);
  });

  it("ignores impossible reports from a device", () => {
    expect(clampFlush(30, 31)).toBe(30);
    expect(clampFlush(100000, null)).toBe(MAX_SECONDS_PER_FLUSH);
    expect(clampFlush(60, 10)).toBe(12);
    expect(clampFlush(-5, 30)).toBe(0);
    expect(clampFlush(Number.NaN, 30)).toBe(0);
    expect(clampFlush(30.9, 100)).toBe(30);
  });

  it("writes minutes for people", () => {
    expect(formatMinutes(60)).toBe("1 minute");
    expect(formatMinutes(61)).toBe("2 minutes");
  });
});
