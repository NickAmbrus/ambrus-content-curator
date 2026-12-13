// Search across YouTube: the pure parts. Nothing runs at import time.
import { decodeEntities } from "./text.ts";
import { type Chapter, videoFacts } from "./video.ts";

// deno-lint-ignore no-explicit-any
type Json = any;

/** How many videos one search asks YouTube for. The price is the same for 1 or 50. */
export const SEARCH_FETCH = 25;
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
    });
  }
  return out;
}
