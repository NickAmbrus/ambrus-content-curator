import type { Chapter } from "./types";

/** One video of a stored YouTube search answer. */
export interface SearchResult {
  id: string;
  title: string;
  channel: string;
  publishedAt: string;
  duration: number | null;
  isShort: boolean;
  description: string | null;
  chapters: Chapter[] | null;
  /** The channel's id on YouTube. Answers stored before 14 Dec 2026 do not carry it. */
  channelId?: string | null;
}

/** A channel in a search answer. */
export interface SearchChannel {
  id: string;
  title: string;
  description: string;
  thumbnail: string | null;
}

/** What a channel page shows: the channel itself and its newest videos. */
export interface ChannelView {
  channel: {
    id: string;
    title: string;
    handle: string | null;
    thumbnail: string | null;
    description: string;
    subscribers: number | null;
  };
  videos: SearchResult[];
}

/** Channels shown above the videos of a search. */
export const SEARCH_CHANNELS = 3;
/** Videos shown on a channel page. */
export const CHANNEL_VIDEOS = 12;

export function isChannelId(value: unknown): value is string {
  return typeof value === "string" && /^UC[\w-]{22}$/.test(value);
}

/** A page inside the app that a channel page may lead back to: a digest, a video or a playlist. Null for anything else. */
export function backPath(value: unknown): string | null {
  return typeof value === "string" && value.length <= 300 && /^\/(f|v|y|playlists)\/[\w\-/?=&%.+]*$/.test(value) ? value : null;
}

/** What the Back button of a channel page says for the page it returns to. */
export function backLabel(path: string): string {
  if (/^\/f\/[^/?]+(\?|$)/.test(path)) return "Back to your digest";
  if (/^\/playlists\/[^/?]+(\?|$)/.test(path)) return "Back to the playlist";
  return "Back to the video";
}

/** The channel's page inside the app. `from` is the page its Back button returns to. Undefined without a channel id. */
export function channelPageHref(channelId: unknown, from?: string): string | undefined {
  if (!isChannelId(channelId)) return undefined;
  return `/c/${channelId}${from ? `?b=${encodeURIComponent(from)}` : ""}`;
}

/** The parts of a channel page. Long videos open with the page. Shorts and live streams load when chosen. */
export const CHANNEL_LISTS = [
  { value: "videos", label: "Videos", some: "videos", none: "This channel has no long videos to show." },
  { value: "shorts", label: "Shorts", some: "Shorts", none: "This channel has no Shorts to show." },
  { value: "live", label: "Live streams", some: "live streams", none: "This channel has no past live streams to show." },
] as const;
export type ChannelList = (typeof CHANNEL_LISTS)[number]["value"];

/** The part the address asks for. Anything unknown is the long videos. */
export function channelList(value: unknown): ChannelList {
  return value === "shorts" || value === "live" ? value : "videos";
}

/** The newest videos of one part of a channel page. */
export function channelVideos(videos: SearchResult[]): SearchResult[] {
  return videos.slice(0, CHANNEL_VIDEOS);
}

/** "12.3K subscribers" in plain words. Null when the channel hides the number. */
export function subscribersLabel(n: number | null): string | null {
  if (n == null || !Number.isFinite(n) || n < 0) return null;
  const short =
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")} million` : n >= 1_000 ? `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, "")} thousand` : String(n);
  return `${short} ${n === 1 ? "subscriber" : "subscribers"}`;
}

/** The channel on YouTube itself. */
export function youtubeChannelUrl(id: string): string {
  return `https://www.youtube.com/channel/${id}`;
}

/** A piece of the about text: plain words, or a web address that can be opened. */
export interface TextPart {
  text: string;
  href?: string;
}

/** A web address read from text. Null for anything other than http and https. */
function webAddress(raw: string): string | null {
  try {
    const url = new URL(/^www\./i.test(raw) ? `https://${raw}` : raw);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

/** The about text cut into words and web addresses, in the order they were written. */
export function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"']+/gi)) {
    const shown = match[0].replace(/[.,;:!?)\]}»]+$/, "");
    const href = webAddress(shown);
    if (!href) continue;
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: shown, href });
    last = start + shown.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Links shown under the about text: every web address the channel wrote there, each once. */
export const CHANNEL_LINKS = 8;
export function channelLinks(description: string): { label: string; href: string }[] {
  const links: { label: string; href: string }[] = [];
  for (const part of linkParts(description)) {
    if (!part.href || links.some((l) => l.href === part.href)) continue;
    const url = new URL(part.href);
    const label = `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}`;
    links.push({ label: label.length > 48 ? `${label.slice(0, 47)}…` : label, href: part.href });
    if (links.length >= CHANNEL_LINKS) break;
  }
  return links;
}

/** A search shows this many videos, then hands over to YouTube. */
export const SEARCH_TOTAL = 12;
export const SEARCH_PAGE_SIZE = 6;

/** The form a search is stored and compared in. The server function uses the same rule. */
export function normalizeQuery(input: unknown): string {
  return String(typeof input === "string" ? input : "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80);
}

export interface SearchPage {
  items: SearchResult[];
  page: number;
  pageCount: number;
  total: number;
}

/** The top videos of an answer, cut into pages. Shorts are left out for people who hide them. */
export function searchPage(results: SearchResult[], hideShorts: boolean, page: number): SearchPage {
  const top = results.filter((r) => !(hideShorts && r.isShort)).slice(0, SEARCH_TOTAL);
  const pageCount = Math.max(1, Math.ceil(top.length / SEARCH_PAGE_SIZE));
  const current = Number.isInteger(page) ? Math.min(Math.max(page, 1), pageCount) : 1;
  return { items: top.slice((current - 1) * SEARCH_PAGE_SIZE, current * SEARCH_PAGE_SIZE), page: current, pageCount, total: top.length };
}

/** The same search on YouTube itself. */
export function youtubeSearchUrl(q: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}
