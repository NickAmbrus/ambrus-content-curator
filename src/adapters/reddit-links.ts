import type { LinkCard } from "./types";

/**
 * Reddit closed its API to new apps, so this app never contacts Reddit.
 * A subreddit becomes a plain link the reader may open at the end of a digest.
 */

const NAME = /^[A-Za-z0-9_]{2,21}$/;

/** Accepts "r/name", "/r/name", a full reddit link or a bare name. Returns the clean name or null. */
export function normalizeSubreddit(input: string): string | null {
  let s = input.trim();
  const fromUrl = /reddit\.com\/r\/([A-Za-z0-9_]+)/i.exec(s);
  if (fromUrl) s = fromUrl[1];
  s = s.replace(/^\/?r\//i, "");
  return NAME.test(s) ? s : null;
}

export function parseSubredditList(input: string, max = 10): string[] {
  const out: string[] = [];
  for (const raw of input.split(/[\s,]+/)) {
    if (!raw) continue;
    const name = normalizeSubreddit(raw);
    if (name && !out.some((o) => o.toLowerCase() === name.toLowerCase())) out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

export function subredditLinks(subreddits: readonly string[]): LinkCard[] {
  return subreddits
    .map((s) => normalizeSubreddit(s))
    .filter((s): s is string => s !== null)
    .map((name) => ({
      label: `r/${name}`,
      hint: "Top posts of today. Opens Reddit.",
      href: `https://www.reddit.com/r/${name}/top/?t=day`,
    }));
}
