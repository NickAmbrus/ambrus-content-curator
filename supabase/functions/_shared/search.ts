// Search across YouTube: the pure parts. Nothing runs at import time.
import { decodeEntities } from "./text.ts";
import { type Chapter, videoFacts } from "./video.ts";

// deno-lint-ignore no-explicit-any
type Json = any;

/** How many videos one search asks YouTube for. The price is the same for 1 or 50. */
export const SEARCH_FETCH = 30;
/** A stored answer is reused for this long. */
export const REUSE_HOURS = 24;
/** Stored answers are deleted after this many days. */
export const KEEP_DAYS = 7;
/** New searches one person can start in a day. */
export const USER_DAILY = 30;

export interface SearchResult {
  id: string;
  title: string;
  channel: string;
  publishedAt: string;
  duration: number | null;
  isShort: boolean;
  description: string | null;
  chapters: Chapter[] | null;
  /** The channel's id on YouTube. The app links the channel name to the channel's page with it. */
  channelId: string | null;
}

/** The form a search is stored and compared in. Empty when there is nothing to search for. */
export function normalizeQuery(input: unknown): string {
  return String(typeof input === "string" ? input : "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80);
}

const VIDEO_ID = /^[\w-]{11}$/;

/** The video ids of a search.list answer, in YouTube's order. */
export function searchIds(searchBody: Json): string[] {
  const ids: string[] = [];
  for (const item of searchBody?.items ?? []) {
    const id = item?.id?.videoId;
    if (typeof id === "string" && VIDEO_ID.test(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * Join a search.list answer with the matching videos.list answer. Live streams
 * and videos that cannot be embedded are left out. When the details are missing
 * (the second call failed), the search answer alone is used.
 */
export function shapeResults(searchBody: Json, videosBody: Json | null): SearchResult[] {
  const details = new Map<string, Json>();
  for (const v of videosBody?.items ?? []) if (typeof v?.id === "string") details.set(v.id, v);
  const out: SearchResult[] = [];
  for (const item of searchBody?.items ?? []) {
    const id = item?.id?.videoId;
    if (typeof id !== "string" || !VIDEO_ID.test(id) || out.some((r) => r.id === id)) continue;
    const full = details.get(id);
    if (videosBody && !full) continue;
    const snippet = full?.snippet ?? item?.snippet ?? {};
    const facts = full ? videoFacts(full, false) : null;
    if (facts && (facts.is_live || !facts.embeddable)) continue;
    if (!facts && item?.snippet?.liveBroadcastContent && item.snippet.liveBroadcastContent !== "none") continue;
    const title = decodeEntities(String(snippet.title ?? "")).trim().slice(0, 300);
    if (!title) continue;
    out.push({
      id,
      title,
      channel: decodeEntities(String(snippet.channelTitle ?? "")).trim().slice(0, 200),
      publishedAt: typeof snippet.publishedAt === "string" ? snippet.publishedAt : new Date(0).toISOString(),
      duration: facts?.duration_seconds ?? null,
      isShort: facts?.is_short ?? false,
      description: facts?.description ?? null,
      chapters: facts?.chapters ?? null,
      channelId: isChannelId(snippet.channelId) ? snippet.channelId : null,
    });
  }
  return out;
}

/** A channel in a search answer. */
export interface SearchChannel {
  id: string;
  title: string;
  description: string;
  thumbnail: string | null;
}

const CHANNEL_ID = /^UC[\w-]{22}$/;
export function isChannelId(value: unknown): value is string {
  return typeof value === "string" && CHANNEL_ID.test(value);
}

/** The channels of a search.list answer, in YouTube's order. */
export function shapeChannels(searchBody: Json, max = 5): SearchChannel[] {
  const out: SearchChannel[] = [];
  for (const item of searchBody?.items ?? []) {
    const id = item?.id?.channelId;
    if (!isChannelId(id) || item?.id?.videoId || out.some((c) => c.id === id)) continue;
    const sn = item?.snippet ?? {};
    const title = decodeEntities(String(sn.title ?? "")).trim().slice(0, 200);
    if (!title) continue;
    out.push({
      id,
      title,
      description: decodeEntities(String(sn.description ?? "")).trim().slice(0, 300),
      thumbnail: sn.thumbnails?.medium?.url ?? sn.thumbnails?.default?.url ?? null,
    });
    if (out.length >= max) break;
  }
  return out;
}

/** What a channel page shows about the channel itself. */
export interface ChannelAbout {
  id: string;
  title: string;
  handle: string | null;
  thumbnail: string | null;
  description: string;
  /** Null when the channel hides the number. */
  subscribers: number | null;
  uploads: string | null;
}

/** Turn one channels.list resource (snippet, contentDetails, statistics) into the channel page's header. */
export function channelAbout(resource: Json): ChannelAbout | null {
  const id = resource?.id;
  if (!isChannelId(id)) return null;
  const sn = resource?.snippet ?? {};
  const st = resource?.statistics ?? {};
  const subs = Number(st.subscriberCount);
  const uploads = resource?.contentDetails?.relatedPlaylists?.uploads;
  const handle = typeof sn.customUrl === "string" && sn.customUrl.trim() ? sn.customUrl.trim() : null;
  return {
    id,
    title: decodeEntities(String(sn.title ?? "")).trim().slice(0, 200) || handle || id,
    handle,
    thumbnail: sn.thumbnails?.medium?.url ?? sn.thumbnails?.default?.url ?? null,
    description: typeof sn.description === "string" ? sn.description.trim().slice(0, 3000) : "",
    subscribers: st.hiddenSubscriberCount === true || !Number.isFinite(subs) ? null : subs,
    uploads: typeof uploads === "string" && uploads ? uploads : null,
  };
}

/** A playlistItems.list answer in the shape `shapeResults` reads, newest first as YouTube lists uploads. */
export function uploadsAsSearch(playlistBody: Json): Json {
  const items = [];
  for (const it of playlistBody?.items ?? []) {
    const videoId = it?.contentDetails?.videoId;
    if (typeof videoId !== "string") continue;
    items.push({
      id: { videoId },
      snippet: {
        title: it?.snippet?.title,
        channelTitle: it?.snippet?.videoOwnerChannelTitle ?? it?.snippet?.channelTitle,
        channelId: it?.snippet?.videoOwnerChannelId ?? it?.snippet?.channelId,
        publishedAt: it?.contentDetails?.videoPublishedAt ?? it?.snippet?.publishedAt,
        liveBroadcastContent: "none",
      },
    });
  }
  return { items };
}

/** The parts of a channel page. "videos" is what the page opens with. Shorts and live streams load when asked for. */
export type ChannelList = "videos" | "shorts" | "live";

export function isChannelList(value: unknown): value is ChannelList {
  return value === "videos" || value === "shorts" || value === "live";
}

/**
 * YouTube keeps a list of its own for each kind of upload of a channel: the id is the channel id
 * with another start. "UULF" holds the long videos, "UUSH" the Shorts, "UULV" the live streams.
 */
export function channelListId(channelId: string, list: ChannelList): string {
  return `${list === "videos" ? "UULF" : list === "shorts" ? "UUSH" : "UULV"}${channelId.slice(2)}`;
}

/**
 * Videos of one part of a channel page. YouTube sorted them into that list itself, so every one is
 * marked as it was sorted. From the list of all uploads (the fallback) only the fitting ones are kept.
 */
export function listVideos(results: SearchResult[], list: ChannelList, fromAllUploads: boolean): SearchResult[] {
  const wantShort = list === "shorts";
  const kept = fromAllUploads ? results.filter((r) => r.isShort === wantShort) : results;
  return kept.map((r) => ({ ...r, isShort: wantShort }));
}
