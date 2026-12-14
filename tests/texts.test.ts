import { describe, expect, it } from "vitest";
import { cleanOverrides, normalizeText, renamed, TEXT_MAX, withRename } from "@/core/texts";

describe("renamed texts", () => {
  it("compares texts without surrounding and repeated spaces", () => {
    expect(normalizeText("  Save \n  settings ")).toBe("Save settings");
  });

  it("shows the new text and keeps a space the original had around it", () => {
    const o = { "Save settings": "Keep it" };
    expect(renamed("Save settings", o)).toBe("Keep it");
    expect(renamed(" Save  settings ", o)).toBe(" Keep it ");
    expect(renamed("Save", o)).toBeNull();
    expect(renamed("", o)).toBeNull();
    expect(renamed("toString", {})).toBeNull();
  });

  it("drops renames that are malformed", () => {
    expect(cleanOverrides({ a: "b", same: "same", empty: "", n: 5, [" x  y "]: " z " })).toEqual({ a: "b", "x y": "z" });
    expect(cleanOverrides(null)).toEqual({});
    expect(cleanOverrides(["a"])).toEqual({});
    expect(cleanOverrides({ a: "b".repeat(TEXT_MAX + 1) })).toEqual({});
  });

  it("adds, changes and takes back one rename", () => {
    const one = withRename({}, " Search ", "Find");
    expect(one).toEqual({ Search: "Find" });
    expect(withRename({ Search: "Find" }, "Search", "Look up")).toEqual({ Search: "Look up" });
    expect(withRename({ Search: "Find" }, "Search", "")).toEqual({});
    expect(withRename({ Search: "Find" }, "Search", "Search")).toEqual({});
    expect(withRename({}, "  ", "x")).toHaveProperty("error");
    expect(withRename({}, "a", "b".repeat(TEXT_MAX + 1))).toHaveProperty("error");
  });
});
