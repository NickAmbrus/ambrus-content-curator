import { describe, expect, it } from "vitest";
import { cleanOverrides, normalizeText, numberPattern, renamed, renameHtml, renameLines, renameString, TEXT_MAX, withRename } from "@/core/texts";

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

describe("renames for texts with numbers, emails and notifications", () => {
  const o = { "The {1} newest videos": "Latest {1} uploads", "{1} new videos on {2} pages.": "{2} pages, {1} videos.", "Custom 1": "Deep work", Unsubscribe: "Stop these emails" };

  it("leaves the numbers open so one rename covers every count", () => {
    expect(numberPattern("3 new videos on 12 pages.")).toEqual({ key: "{1} new videos on {2} pages.", numbers: ["3", "12"] });
    expect(renamed("The 12 newest videos", o)).toBe("Latest 12 uploads");
    expect(renamed("The 7 newest videos", o)).toBe("Latest 7 uploads");
    expect(renameString("40 new videos on 10 pages.", o)).toBe("10 pages, 40 videos.");
  });

  it("prefers the exact wording over the wording with open numbers", () => {
    expect(renamed("Custom 1", o)).toBe("Deep work");
    expect(renamed("Custom 2", o)).toBeNull();
    expect(renamed("Custom 1", { ...o, "Custom {1}": "Goal {1}" })).toBe("Deep work");
    expect(renamed("Custom 2", { ...o, "Custom {1}": "Goal {1}" })).toBe("Goal 2");
  });

  it("renames texts between the tags of an email and keeps the tags", () => {
    const html = '<p style="x">The 5 newest videos</p><a href="https://a.b/?x=1&amp;y=2">Unsubscribe</a><p>Tom &amp; Co</p>';
    expect(renameHtml(html, o)).toBe('<p style="x">Latest 5 uploads</p><a href="https://a.b/?x=1&amp;y=2">Stop these emails</a><p>Tom &amp; Co</p>');
    expect(renameHtml(html, {})).toBe(html);
    expect(renameHtml("<p>Unsubscribe</p>", { Unsubscribe: "a < b & c" })).toBe("<p>a &lt; b &amp; c</p>");
  });

  it("renames whole lines of the plain-text email", () => {
    expect(renameLines("Hello\nUnsubscribe\nThe 2 newest videos", o)).toBe("Hello\nStop these emails\nLatest 2 uploads");
  });
});
