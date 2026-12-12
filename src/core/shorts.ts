/** YouTube Shorts can be up to three minutes long. */
export const SHORT_MAX_SECONDS = 180;

/**
 * Final verdict used by enrichment. A video is a Short when the channel feed
 * linked it under /shorts/, or when it is at most three minutes long and taller
 * than it is wide.
 */
export function classifyShort(input: {
  rssShort: boolean;
  durationSeconds: number | null;
  width?: number | null;
  height?: number | null;
}): boolean {
  if (input.rssShort) return true;
  const { durationSeconds: d, width: w, height: h } = input;
  if (d == null || d > SHORT_MAX_SECONDS) return false;
  if (w == null || h == null) return false;
  return h > w;
}

/** What the feed filter uses: the final verdict when known, the feed hint until then. */
export function treatAsShort(item: { isShort: boolean | null; rssShort: boolean }): boolean {
  return item.isShort ?? item.rssShort;
}
