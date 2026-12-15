/**
 * The keyboard shortcuts of the app. They are the ones YouTube uses, so nothing has to be learned again.
 * This file only decides what a key means. The player and the top bar carry it out.
 */

export interface KeyPress {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

export interface KeyContext {
  /** The reader is typing in a text field, or moving a slider. No shortcut applies. */
  typing: boolean;
  /** A button or link has the focus. Space and Enter belong to it. */
  onControl: boolean;
  /** The player fills the screen. The up and down arrows then set the volume, otherwise they scroll the page. */
  big: boolean;
}

export type PlayerAction =
  | { type: "toggle" }
  | { type: "seek"; by: number }
  | { type: "seekTo"; fraction: number }
  | { type: "mute" }
  | { type: "fullscreen" }
  | { type: "captions" }
  | { type: "rate"; step: 1 | -1 }
  | { type: "volume"; by: number }
  | { type: "next" }
  | { type: "previous" };

/** What a key does on a page with a video. Null when the key is left to the browser. */
export function playerShortcut(e: KeyPress, ctx: KeyContext): PlayerAction | null {
  if (ctx.typing || e.ctrlKey || e.metaKey || e.altKey) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.shiftKey) {
    if (key === "n") return { type: "next" };
    if (key === "p") return { type: "previous" };
    if (e.key === ">") return { type: "rate", step: 1 };
    if (e.key === "<") return { type: "rate", step: -1 };
    return null;
  }
  switch (key) {
    case " ":
      return ctx.onControl ? null : { type: "toggle" };
    case "k":
      return { type: "toggle" };
    case "j":
      return { type: "seek", by: -10 };
    case "l":
      return { type: "seek", by: 10 };
    case "ArrowLeft":
      return { type: "seek", by: -5 };
    case "ArrowRight":
      return { type: "seek", by: 5 };
    case "ArrowUp":
      return ctx.big ? { type: "volume", by: 5 } : null;
    case "ArrowDown":
      return ctx.big ? { type: "volume", by: -5 } : null;
    case "m":
      return { type: "mute" };
    case "f":
      return { type: "fullscreen" };
    case "c":
      return { type: "captions" };
    default:
      return /^[0-9]$/.test(key) ? { type: "seekTo", fraction: Number(key) / 10 } : null;
  }
}

/** The "/" key puts the cursor in the search bar, as on YouTube. */
export function isSearchShortcut(e: KeyPress, typing: boolean): boolean {
  return !typing && e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey;
}

/** The next speed up or down in the list of speeds. Stays at the ends. */
export function stepRate(rates: readonly number[], current: number, step: 1 | -1): number {
  const at = rates.indexOf(current);
  const from = at >= 0 ? at : rates.findIndex((r) => r >= current);
  const next = Math.max(0, Math.min(rates.length - 1, (from >= 0 ? from : rates.length - 1) + step));
  return rates[next];
}

/** What the list under the player says. */
export const PLAYER_SHORTCUTS: readonly { keys: string; does: string }[] = [
  { keys: "/", does: "Go to the search bar" },
  { keys: "K or Space", does: "Play or pause" },
  { keys: "J and L", does: "Back or forward 10 seconds" },
  { keys: "← and →", does: "Back or forward 5 seconds" },
  { keys: "0 to 9", does: "Jump to 0% to 90% of the video" },
  { keys: "M", does: "Mute or unmute" },
  { keys: "F or a double click on the video", does: "Full screen on or off" },
  { keys: "C", does: "Captions on or off" },
  { keys: "Shift + > and Shift + <", does: "Faster or slower" },
  { keys: "↑ and ↓", does: "Volume, in full screen" },
  { keys: "Shift + N and Shift + P", does: "Next or previous video of a digest" },
];
