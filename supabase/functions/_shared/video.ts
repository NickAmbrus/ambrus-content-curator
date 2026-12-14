// Reading YouTube Data API resources. Pure: no network, no environment.
import { cleanTitle } from "./text.ts";

/**
 * videos.list only returns player.embedWidth / player.embedHeight when the
 * request carries maxWidth and/or maxHeight (and the aspect ratio is known).
 * With both set to the same number the player is scaled to fit a square box,
 * so a vertical video comes back as 563x1000 and a 16:9 one as 1000x563.
 * Checked against the live API on 12 Dec 2026; the values arrive as strings.
 */
export const EMBED_BOX = 1000;
export const SHORT_MAX_SECONDS = 180;

/** ISO 8601 duration ("PT1H2M3S", "P1DT2H", "P0D") to whole seconds. Null when unreadable. */
export function parseIsoDuration(value: string | null | undefined): number | null {
  if (typeof value !== "string") return null;
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)(?:\.\d+)?S)?)?$/.exec(
    value.trim(),
  );
  if (!m) return null;
  if (m.slice(1).every((p) => p === undefined)) return null; // "P" or "PT" alone
  if (value.trim().endsWith("T")) return null;
  const [w, d, h, min, s] = m.slice(1).map((p) => (p === undefined ? 0 : Number(p)));
  return w * 604_800 + d * 86_400 + h * 3_600 + min * 60 + s;
}

/** The API sends the embed size as strings ("563"). Null when missing or not a positive number. */
export function toDimension(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

export interface ShortInput {
  rssShort: boolean;
  durationSeconds: number | null;
  embedWidth: number | null;
  embedHeight: number | null;
}

/**
 * A Short is what the channel feed linked as /shorts/, or a video of at most
 * three minutes that is taller than wide. A duration of 0 means "live or not
 * known yet", so it never counts as short on its own.
 */
export function classifyShort(v: ShortInput): boolean {
  if (v.rssShort) return true;
  if (v.durationSeconds === null || v.durationSeconds <= 0) return false;
  if (v.durationSeconds > SHORT_MAX_SECONDS) return false;
  if (v.embedWidth === null || v.embedHeight === null) return false;
  return v.embedHeight > v.embedWidth;
}

export function isLiveFlag(liveBroadcastContent: unknown): boolean {
  return liveBroadcastContent === "live" || liveBroadcastContent === "upcoming";
}

// deno-lint-ignore no-explicit-any
type Json = any;

export interface Chapter {
  /** Where the chapter starts, in seconds. */
  t: number;
  title: string;
}

const STAMP = "[\\[(]?((?:\\d{1,2}:)?\\d{1,2}:\\d{2})[\\])]?";
const STAMP_FIRST = new RegExp(`^[\\s\\-–—•*▶►➤➡]*${STAMP}[\\s\\-–—:|.]*(.+?)\\s*$`);
const STAMP_LAST = new RegExp(`^(.+?)[\\s\\-–—:|]*${STAMP}\\s*$`);

function stampSeconds(stamp: string): number {
  return stamp.split(":").map(Number).reduce((total, part) => total * 60 + part, 0);
}

/**
 * Chapters as YouTube itself reads them: timestamp lines in the description,
 * the first at 0:00, at least three, in rising order. Null when there are none.
 */
export function parseChapters(description: unknown, durationSeconds: number | null): Chapter[] | null {
  if (typeof description !== "string" || !description) return null;
  const out: Chapter[] = [];
  for (const line of description.split(/\r?\n/)) {
    if (line.length > 300) continue;
    const first = STAMP_FIRST.exec(line);
    const last = first ? null : STAMP_LAST.exec(line);
    const stamp = first?.[1] ?? last?.[2];
    const rawTitle = first?.[2] ?? last?.[1];
    if (!stamp || !rawTitle) continue;
    const t = stampSeconds(stamp);
    const title = rawTitle.replace(/^[\s\-–—:|.]+|[\s\-–—:|]+$/g, "").slice(0, 120);
    if (!title) continue;
    if (out.length === 0 && t !== 0) continue; // the list has to start at 0:00
    if (out.length > 0 && t <= out[out.length - 1].t) continue;
    if (durationSeconds != null && durationSeconds > 0 && t >= durationSeconds) continue;
    out.push({ t, title });
    if (out.length >= 100) break;
  }
  return out.length >= 3 ? out : null;
}

export interface VideoFacts {
  duration_seconds: number | null;
  is_live: boolean;
  embeddable: boolean;
  is_short: boolean;
  /** YouTube's category number, for example 27 for Education. */
  category_id: number | null;
  chapters: Chapter[] | null;
  /** The video's own description, cut to a sensible length. */
  description: string | null;
}

/** Turn one videos.list resource into the columns enrichment writes. */
export function videoFacts(resource: Json, rssShort: boolean): VideoFacts {
  const duration = parseIsoDuration(resource?.contentDetails?.duration);
  const category = Number(resource?.snippet?.categoryId);
  return {
    category_id: Number.isInteger(category) && category > 0 ? category : null,
    chapters: parseChapters(resource?.snippet?.description, duration),
    description: typeof resource?.snippet?.description === "string" && resource.snippet.description.trim() ? resource.snippet.description.slice(0, 5000) : null,
    duration_seconds: duration,
    is_live: isLiveFlag(resource?.snippet?.liveBroadcastContent),
    embeddable: resource?.status?.embeddable === true,
    is_short: classifyShort({
      rssShort,
      durationSeconds: duration,
      embedWidth: toDimension(resource?.player?.embedWidth),
      embedHeight: toDimension(resource?.player?.embedHeight),
    }),
  };
}

export interface ChannelFacts {
  external_id: string;
  title: string;
  handle: string | null;
  thumbnail_url: string | null;
  uploads_playlist_id: string | null;
  /** YouTube's topic labels. Null when the answer did not include them. */
  topics: string[] | null;
}

/** Turn one channels.list resource (snippet, contentDetails) into source columns. */
export function channelFacts(resource: Json): ChannelFacts | null {
  const id = resource?.id;
  if (typeof id !== "string" || !id) return null;
  const sn = resource?.snippet ?? {};
  const thumbs = sn.thumbnails ?? {};
  const handle = typeof sn.customUrl === "string" && sn.customUrl.trim() ? sn.customUrl.trim() : null;
  const uploads = resource?.contentDetails?.relatedPlaylists?.uploads;
  return {
    external_id: id,
    title: cleanTitle(sn.title) || handle || id,
    handle,
    thumbnail_url: thumbs.medium?.url ?? thumbs.default?.url ?? null,
    uploads_playlist_id: typeof uploads === "string" && uploads ? uploads : null,
    topics: topicNames(resource?.topicDetails?.topicCategories),
  };
}

/**
 * YouTube labels a channel with topics as Wikipedia addresses. This keeps the last part of each:
 * ".../wiki/Hip_hop_music" becomes "Hip_hop_music". Null when the answer carried no topics at all,
 * so a call that did not ask for them never wipes stored ones.
 */
export function topicNames(urls: unknown): string[] | null {
  if (!Array.isArray(urls)) return null;
  const out: string[] = [];
  for (const u of urls) {
    if (typeof u !== "string") continue;
    let name = u.slice(u.lastIndexOf("/") + 1);
    try {
      name = decodeURIComponent(name);
    } catch {
      // Kept as it came.
    }
    name = name.trim().slice(0, 80);
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= 12) break;
  }
  return out;
}

/** Channel ids featured in a channel's "multiplechannels" sections, in page order. */
export function featuredChannelIds(sections: Json[], ownId: string, max = 8): string[] {
  const out: string[] = [];
  for (const s of sections ?? []) {
    if (String(s?.snippet?.type ?? "").toLowerCase() !== "multiplechannels") continue;
    for (const id of s?.contentDetails?.channels ?? []) {
      if (typeof id !== "string" || id === ownId || out.includes(id)) continue;
      if (!/^UC[A-Za-z0-9_-]{22}$/.test(id)) continue;
      out.push(id);
      if (out.length >= max) return out;
    }
  }
  return out;
}
