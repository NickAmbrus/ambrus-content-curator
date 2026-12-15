import { describe, expect, it } from "vitest";
import { isSearchShortcut, playerShortcut, stepRate } from "@/core/shortcuts";

const free = { typing: false, onControl: false, big: false };

describe("keyboard shortcuts, as on YouTube", () => {
  it("plays and pauses with K and Space", () => {
    expect(playerShortcut({ key: "k" }, free)).toEqual({ type: "toggle" });
    expect(playerShortcut({ key: "K" }, free)).toEqual({ type: "toggle" });
    expect(playerShortcut({ key: " " }, free)).toEqual({ type: "toggle" });
  });

  it("leaves Space to a button that has the focus", () => {
    expect(playerShortcut({ key: " " }, { ...free, onControl: true })).toBeNull();
    expect(playerShortcut({ key: "k" }, { ...free, onControl: true })).toEqual({ type: "toggle" });
  });

  it("moves 10 seconds with J and L, 5 with the arrows, and to a tenth with a digit", () => {
    expect(playerShortcut({ key: "j" }, free)).toEqual({ type: "seek", by: -10 });
    expect(playerShortcut({ key: "l" }, free)).toEqual({ type: "seek", by: 10 });
    expect(playerShortcut({ key: "ArrowLeft" }, free)).toEqual({ type: "seek", by: -5 });
    expect(playerShortcut({ key: "ArrowRight" }, free)).toEqual({ type: "seek", by: 5 });
    expect(playerShortcut({ key: "3" }, free)).toEqual({ type: "seekTo", fraction: 0.3 });
    expect(playerShortcut({ key: "0" }, free)).toEqual({ type: "seekTo", fraction: 0 });
  });

  it("mutes, fills the screen and shows captions with M, F and C", () => {
    expect(playerShortcut({ key: "m" }, free)).toEqual({ type: "mute" });
    expect(playerShortcut({ key: "f" }, free)).toEqual({ type: "fullscreen" });
    expect(playerShortcut({ key: "c" }, free)).toEqual({ type: "captions" });
  });

  it("changes the speed with Shift and the angle brackets", () => {
    expect(playerShortcut({ key: ">", shiftKey: true }, free)).toEqual({ type: "rate", step: 1 });
    expect(playerShortcut({ key: "<", shiftKey: true }, free)).toEqual({ type: "rate", step: -1 });
    expect(stepRate([1, 1.25, 1.5, 1.75, 2], 1.5, 1)).toBe(1.75);
    expect(stepRate([1, 1.25, 1.5, 1.75, 2], 2, 1)).toBe(2);
    expect(stepRate([1, 1.25, 1.5, 1.75, 2], 1, -1)).toBe(1);
  });

  it("goes to the next and the previous video with Shift+N and Shift+P", () => {
    expect(playerShortcut({ key: "N", shiftKey: true }, free)).toEqual({ type: "next" });
    expect(playerShortcut({ key: "P", shiftKey: true }, free)).toEqual({ type: "previous" });
    expect(playerShortcut({ key: "n" }, free)).toBeNull();
  });

  it("lets the up and down arrows scroll the page, and sets the volume with them in full screen", () => {
    expect(playerShortcut({ key: "ArrowUp" }, free)).toBeNull();
    expect(playerShortcut({ key: "ArrowDown" }, free)).toBeNull();
    expect(playerShortcut({ key: "ArrowUp" }, { ...free, big: true })).toEqual({ type: "volume", by: 5 });
    expect(playerShortcut({ key: "ArrowDown" }, { ...free, big: true })).toEqual({ type: "volume", by: -5 });
  });

  it("does nothing while the reader types, or with Ctrl, Cmd or Alt held", () => {
    expect(playerShortcut({ key: "k" }, { ...free, typing: true })).toBeNull();
    expect(playerShortcut({ key: "f", metaKey: true }, free)).toBeNull();
    expect(playerShortcut({ key: "l", ctrlKey: true }, free)).toBeNull();
    expect(playerShortcut({ key: "c", altKey: true }, free)).toBeNull();
  });

  it("puts the cursor in the search bar with the slash key", () => {
    expect(isSearchShortcut({ key: "/" }, false)).toBe(true);
    expect(isSearchShortcut({ key: "/" }, true)).toBe(false);
    expect(isSearchShortcut({ key: "/", metaKey: true }, false)).toBe(false);
    expect(isSearchShortcut({ key: "s" }, false)).toBe(false);
  });
});
