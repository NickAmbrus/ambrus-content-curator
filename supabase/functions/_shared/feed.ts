// YouTube channel feed (Atom) parsing. Pure: no network, no environment.
import { cleanTitle, decodeEntities } from "./text.ts";

export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
export const MAX_ITEM_AGE_DAYS = 21;
const DAY_MS = 86_400_000;

export interface FeedEntry {
  videoId: string;
  title: string;
  /** ISO 8601, UTC. */
  publishedAt: string;
  link: string | null;
  /** The feed linked the video as /shorts/<id>. */
  rssShort: boolean;
  thumbnailUrl: string;
}

export interface ParsedFeed {
  /** Channel title, null when the feed has none. */
  title: string | null;
  entries: FeedEntry[];
}

export function thumbnailFor(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function textOf(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (!m) return null;
  const raw = m[1].replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1");
  return decodeEntities(raw).trim();
}

function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  return m ? decodeEntities(m[1] ?? m[2] ?? "") : null;
}

function alternateLink(xml: string): string | null {
  const re = /<link\b([^>]*?)\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    if (attr(m[1], "rel") === "alternate") return attr(m[1], "href");
  }
  return null;
}

/**
 * Parse a channel feed. Returns null when the text is not an Atom feed at all
 * (an error page, for example), so the caller can treat it as a failed fetch.
 * Entries that lack a video id or a readable date are skipped.
 */
export function parseFeed(xml: string): ParsedFeed | null {
  if (!/<feed[\s>]/.test(xml)) return null;
  const firstEntry = xml.search(/<entry[\s>]/);
  const head = firstEntry === -1 ? xml : xml.slice(0, firstEntry);
  const title = cleanTitle(textOf(head, "title")) || null;

  const entries: FeedEntry[] = [];
  const seen = new Set<string>();
  const re = /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const body = m[1];
    const videoId = textOf(body, "yt:videoId") ?? "";
    if (!VIDEO_ID_RE.test(videoId) || seen.has(videoId)) continue;
    const published = Date.parse(textOf(body, "published") ?? "");
    if (!Number.isFinite(published)) continue;
    const link = alternateLink(body);
    seen.add(videoId);
    entries.push({
      videoId,
      title: cleanTitle(textOf(body, "title")) || "Untitled",
      publishedAt: new Date(published).toISOString(),
      link,
      rssShort: link !== null && link.includes("/shorts/"),
      thumbnailUrl: thumbnailFor(videoId),
    });
  }
  return { title, entries };
}

/** Entries published within the last `maxAgeDays` days. */
export function recentEntries<T extends { publishedAt: string }>(
  entries: T[],
  nowMs: number,
  maxAgeDays = MAX_ITEM_AGE_DAYS,
): T[] {
  const cutoff = nowMs - maxAgeDays * DAY_MS;
  return entries.filter((e) => Date.parse(e.publishedAt) >= cutoff);
}

/** Publication time of the newest entry, or null for an empty feed. */
export function newestPublishedMs(entries: { publishedAt: string }[]): number | null {
  let newest: number | null = null;
  for (const e of entries) {
    const t = Date.parse(e.publishedAt);
    if (Number.isFinite(t) && (newest === null || t > newest)) newest = t;
  }
  return newest;
}
