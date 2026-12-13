/**
 * Finds the channels in whatever a person pasted into "add channels".
 * Pure text work: no network. The server still checks every entry.
 *
 * Two shapes are understood:
 *  1. YouTube's own subscription list (youtube.com/feed/channels) copied whole.
 *     Every channel there has a line like "@name•151k subscribers", so only
 *     those names are taken and the descriptions around them are ignored.
 *  2. Links and @names typed or pasted by hand, one per line or mixed with text.
 */

const HANDLE = "[\\p{L}\\p{N}._\\-\\u00B7]{3,30}";
/** "@name•" as YouTube prints it in a channel list. */
const LISTED_HANDLE = new RegExp(`(?:^|\\s)(@${HANDLE})[ \\t]*\\u2022`, "gu");
/** "@name" standing on its own, so the "@gmail.com" of an email address never counts. */
const LOOSE_HANDLE = new RegExp(`(?:^|[\\s,;(])(@${HANDLE})(?=$|[\\s,;)])`, "gu");
const LINK = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s<>"'()]+/gi;
const CHANNEL_ID = /(?:^|\s)(UC[A-Za-z0-9_-]{22})(?=$|\s)/g;

/** The most channels one paste may add. A person can follow 150 channels in total. */
export const MAX_PASTED_CHANNELS = 150;

export interface PastedChannels {
  /** What to look up, in the order it appeared, without repeats. */
  inputs: string[];
  /** True when the text was a copied YouTube subscription list. */
  fromSubscriptionList: boolean;
  /** How many further entries were left out because of the limit. */
  leftOut: number;
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

const trimHandle = (h: string) => h.replace(/[.\-]+$/, "");

export function extractChannelInputs(raw: string, max: number = MAX_PASTED_CHANNELS): PastedChannels {
  const text = String(raw ?? "").slice(0, 400_000);
  const finish = (all: string[], fromSubscriptionList: boolean): PastedChannels => {
    const list = unique(all.filter((v) => v.length > 1));
    return { inputs: list.slice(0, max), fromSubscriptionList, leftOut: Math.max(0, list.length - max) };
  };

  const listed = [...text.matchAll(LISTED_HANDLE)].map((m) => trimHandle(m[1]));
  if (listed.length > 0) return finish(listed, true);

  // Keep the order in which things were written.
  const found: { at: number; value: string }[] = [];
  for (const m of text.matchAll(LINK)) found.push({ at: m.index, value: m[0].replace(/[.,;:!?]+$/, "") });
  const linkRanges = found.map((f) => [f.at, f.at + f.value.length] as const);
  const insideLink = (at: number) => linkRanges.some(([a, b]) => at >= a && at < b);
  for (const m of text.matchAll(LOOSE_HANDLE)) {
    const at = m.index + m[0].indexOf("@");
    if (!insideLink(at)) found.push({ at, value: trimHandle(m[1]) });
  }
  for (const m of text.matchAll(CHANNEL_ID)) {
    const at = m.index + m[0].indexOf("UC");
    if (!insideLink(at)) found.push({ at, value: m[1] });
  }
  if (found.length > 0) return finish(found.sort((a, b) => a.at - b.at).map((f) => f.value), false);

  // Nothing recognisable. Pass a few lines on so the server can explain what is wrong with them.
  const lines = text.split(/[\n,]+/).map((l) => l.trim().slice(0, 300)).filter(Boolean);
  return finish(lines.slice(0, 5), false);
}
