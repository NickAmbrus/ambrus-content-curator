import { describe, expect, it } from "vitest";
import { classifyShort, treatAsShort } from "@/core/shorts";

describe("Shorts filter", () => {
  it("trusts the channel feed's /shorts/ link", () => {
    expect(classifyShort({ rssShort: true, durationSeconds: null })).toBe(true);
    expect(classifyShort({ rssShort: true, durationSeconds: 900, width: 1920, height: 1080 })).toBe(true);
  });

  it("catches short vertical videos the feed did not flag", () => {
    expect(classifyShort({ rssShort: false, durationSeconds: 45, width: 1080, height: 1920 })).toBe(true);
    expect(classifyShort({ rssShort: false, durationSeconds: 180, width: 1080, height: 1920 })).toBe(true);
  });

  it("keeps short horizontal clips, long vertical videos and unknown shapes", () => {
    expect(classifyShort({ rssShort: false, durationSeconds: 45, width: 1920, height: 1080 })).toBe(false);
    expect(classifyShort({ rssShort: false, durationSeconds: 181, width: 1080, height: 1920 })).toBe(false);
    expect(classifyShort({ rssShort: false, durationSeconds: 45 })).toBe(false);
    expect(classifyShort({ rssShort: false, durationSeconds: null, width: 1080, height: 1920 })).toBe(false);
    expect(classifyShort({ rssShort: false, durationSeconds: 45, width: 1080, height: 1080 })).toBe(false);
  });

  it("uses the feed hint only until the final verdict exists", () => {
    expect(treatAsShort({ isShort: null, rssShort: true })).toBe(true);
    expect(treatAsShort({ isShort: null, rssShort: false })).toBe(false);
    expect(treatAsShort({ isShort: false, rssShort: true })).toBe(false);
    expect(treatAsShort({ isShort: true, rssShort: false })).toBe(true);
  });
});
