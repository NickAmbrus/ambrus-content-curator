import { describe, expect, it } from "vitest";
import { getPage, pageCount, parsePage } from "@/core/paging";

describe("paging", () => {
  it("counts pages", () => {
    expect(pageCount(0, 6)).toBe(1);
    expect(pageCount(6, 6)).toBe(1);
    expect(pageCount(7, 6)).toBe(2);
    expect(pageCount(18, 6)).toBe(3);
    expect(() => pageCount(5, 0)).toThrow();
  });

  it("slices the frozen list", () => {
    expect(getPage(14, 6, 1)).toMatchObject({ start: 0, end: 6, hasNext: true, hasPrev: false, isLast: false, valid: true });
    expect(getPage(14, 6, 3)).toMatchObject({ start: 12, end: 14, hasNext: false, hasPrev: true, isLast: true, valid: true });
  });

  it("has nothing after the last page", () => {
    const beyond = getPage(14, 6, 4);
    expect(beyond.valid).toBe(false);
    expect(beyond.page).toBe(3);
    expect(beyond.hasNext).toBe(false);
  });

  it("covers every item exactly once across the pages", () => {
    for (const [total, size] of [[1, 3], [17, 5], [24, 12], [60, 7]]) {
      const seen: number[] = [];
      const count = pageCount(total, size);
      for (let p = 1; p <= count; p++) {
        const info = getPage(total, size, p);
        for (let i = info.start; i < info.end; i++) seen.push(i);
      }
      expect(seen).toEqual(Array.from({ length: total }, (_, i) => i));
    }
  });

  it("an empty digest is a single finished page", () => {
    expect(getPage(0, 6, 1)).toMatchObject({ start: 0, end: 0, isLast: true, valid: true });
  });

  it("reads the page number from the address safely", () => {
    expect(parsePage("2")).toBe(2);
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-3")).toBe(1);
    expect(parsePage("2.5")).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage(["3", "9"])).toBe(3);
    expect(parsePage("99999999999")).toBe(1);
  });
});
