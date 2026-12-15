"use client";

import { useEffect, useRef } from "react";

/** Two clicks on the video this close together count as a double click. */
const DOUBLE_CLICK_MS = 450;

/**
 * A click on a video moves the keyboard into YouTube's own frame. The app's keys do not
 * arrive there, and F is switched off inside it. This hook hands the keyboard back to the
 * page right after such a click, so every shortcut keeps working.
 *
 * The page cannot see clicks inside the frame. It can see the moment the frame takes the
 * keyboard, which happens on every click once the page has it back. Two of those moments
 * close together are a double click.
 *
 * Only on computers: a phone has no keyboard to hand back, and a double tap there already
 * skips 10 seconds in YouTube's player.
 */
export function useVideoClicks(onDoubleClick?: (frame: HTMLIFrameElement) => void): void {
  const handler = useRef(onDoubleClick);
  useEffect(() => {
    handler.current = onDoubleClick;
  }, [onDoubleClick]);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    let lastTab = 0;
    let lastClick = 0;
    let lastFrame: HTMLIFrameElement | null = null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") lastTab = Date.now();
    };
    const onBlur = () => {
      window.setTimeout(() => {
        const frame = document.activeElement;
        if (!(frame instanceof HTMLIFrameElement)) return;
        // Reached with the Tab key: the reader wants YouTube's own buttons, so the keyboard stays there.
        if (Date.now() - lastTab < 300) return;
        frame.blur();
        window.focus();
        const now = Date.now();
        if (lastFrame === frame && now - lastClick < DOUBLE_CLICK_MS) {
          lastClick = 0;
          handler.current?.(frame);
        } else {
          lastClick = now;
          lastFrame = frame;
        }
      }, 0);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
}
