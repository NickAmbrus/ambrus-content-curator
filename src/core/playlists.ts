import type { Chapter } from "./types";
import { isChannelId } from "./search";

/**
 * Playlists inside the app. Two come ready made, the rest are named by the reader.
 * They are stored in the app only: nothing here reads or changes playlists on YouTube.
 */

export const PLAYLIST_LIMIT = 30;
export const PLAYLIST_VIDEOS = 500;
export const PLAYLIST_NAME_MAX = 40;

export type PlaylistKind = "later" | "liked" | "custom" | "youtube";

/** The two lists every account starts with, in display order. */
export const BUILT_IN_PLAYLISTS: readonly { kind: Exclude<PlaylistKind, "custom">; name: string }[] = [
  { kind: "later", name: "Watch later" },
  { kind: "liked", name: "Liked videos" },
];

export function isPlaylistId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function isVideoId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{11}$/.test(value);
}

/** A typed name with its spaces tidied. Null when nothing usable is left. */
export function cleanPlaylistName(raw: unknown): string | null {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, PLAYLIST_NAME_MAX).trim();
  return name ? name : null;
}

/** What is kept of a video when it is saved, so the list and the player work later without asking YouTube again. */
export interface PlaylistVideo {
  id: string;
  title: string;
  channel: string;
  publishedAt: string | null;
  duration: number | null;
  description: string | null;
  chapters: Chapter[] | null;
  /** The channel's id on YouTube, when the page that saves the video knows it. */
  channelId?: string | null;
}

/** Checks a video that arrives from the browser. Null when it is not a video. */
export function cleanPlaylistVideo(raw: unknown): PlaylistVideo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isVideoId(r.id)) return null;
  const title = String(r.title ?? "").trim().slice(0, 300);
  if (!title) return null;
  const published = typeof r.publishedAt === "string" && !Number.isNaN(Date.parse(r.publishedAt)) ? new Date(r.publishedAt).toISOString() : null;
  const duration = typeof r.duration === "number" && Number.isFinite(r.duration) && r.duration >= 0 && r.duration <= 864_000 ? Math.floor(r.duration) : null;
  const description = typeof r.description === "string" && r.description.trim() ? r.description.slice(0, 6000) : null;
  const chapters = Array.isArray(r.chapters)
    ? r.chapters
        .flatMap((c) => {
          const t = (c as Chapter | null)?.t;
          const label = String((c as Chapter | null)?.title ?? "").slice(0, 200);
          return typeof t === "number" && Number.isFinite(t) && t >= 0 && label ? [{ t: Math.floor(t), title: label }] : [];
        })
        .slice(0, 100)
    : [];
  return { id: r.id, title, channel: String(r.channel ?? "").trim().slice(0, 200), publishedAt: published, duration, description, chapters: chapters.length ? chapters : null, channelId: isChannelId(r.channelId) ? r.channelId : null };
}

/** "1 video", "12 videos". */
export function videosLabel(n: number): string {
  return `${n} ${n === 1 ? "video" : "videos"}`;
}

/** Watch later first, Liked videos second, then the reader's own lists by name. */
export function sortPlaylists<T extends { kind: string; name: string }>(lists: T[]): T[] {
  const rank = (kind: string) => (kind === "later" ? 0 : kind === "liked" ? 1 : kind === "youtube" ? 3 : 2);
  return [...lists].sort((a, b) => rank(a.kind) - rank(b.kind) || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

// ---------------------------------------------------------------------------
// Copies of the reader's own YouTube playlists
// ---------------------------------------------------------------------------

/** One import copies this many playlists, and this many videos of each. Both keep the cost in YouTube's daily allowance small. */
export const YOUTUBE_LISTS = 25;
export const YOUTUBE_LIST_VIDEOS = 200;

/** "PT1H2M3S" as seconds. Null for anything else, live streams included. */
export function isoDurationSeconds(raw: unknown): number | null {
  const m = typeof raw === "string" ? /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(raw) : null;
  if (!m || raw === "P" || raw === "PT") return null;
  const total = Number(m[1] ?? 0) * 86_400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
  return total > 0 && total <= 864_000 ? total : null;
}

export interface YoutubeListVideo {
  id: string;
  title: string;
  channel: string;
  publishedAt: string | null;
  addedAt: string | null;
  description: string | null;
  channelId: string | null;
}

const isoOrNull = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);

/**
 * The videos of one page of YouTube's answer for a playlist. Private and deleted
 * videos carry no publishing date and are left out.
 */
export function youtubeListVideos(items: unknown): YoutubeListVideo[] {
  if (!Array.isArray(items)) return [];
  const out: YoutubeListVideo[] = [];
  for (const raw of items) {
    const snippet = (raw as { snippet?: Record<string, unknown> } | null)?.snippet ?? {};
    const details = (raw as { contentDetails?: Record<string, unknown> } | null)?.contentDetails ?? {};
    const id = details.videoId ?? (snippet.resourceId as { videoId?: unknown } | undefined)?.videoId;
    const publishedAt = isoOrNull(details.videoPublishedAt);
    const title = String(snippet.title ?? "").trim().slice(0, 300);
    if (!isVideoId(id) || !publishedAt || !title || out.some((v) => v.id === id)) continue;
    const description = typeof snippet.description === "string" && snippet.description.trim() ? snippet.description.slice(0, 6000) : null;
    out.push({ id, title, channel: String(snippet.videoOwnerChannelTitle ?? "").trim().slice(0, 200), publishedAt, addedAt: isoOrNull(snippet.publishedAt), description, channelId: isChannelId(snippet.videoOwnerChannelId) ? snippet.videoOwnerChannelId : null });
  }
  return out;
}

/** What the Playlists page says after an import. Undefined when the address carries no such result. */
export function youtubeImportMessage(sp: Record<string, string | string[] | undefined>): string | undefined {
  const num = (key: string) => {
    const n = Number.parseInt(typeof sp[key] === "string" ? (sp[key] as string) : "0", 10);
    return Number.isInteger(n) && n > 0 ? n : 0;
  };
  if (sp.ok === "yt_imported") {
    const lists = num("lists");
    if (lists === 0) return "YouTube shows no playlists for this Google account.";
    const parts = [`Copied from YouTube: ${lists} ${lists === 1 ? "playlist" : "playlists"} with ${videosLabel(num("videos"))}.`];
    if (num("more") > 0) parts.push(`${num("more")} more were left out, because ${YOUTUBE_LISTS} is the most.`);
    if (num("partial") > 0) parts.push("Today's YouTube allowance ran out before all of them were read. Try again tomorrow for the rest.");
    return parts.join(" ");
  }
  switch (sp.err) {
    case "google_denied":
      return "Google did not give the app permission to read your playlists. Nothing was changed.";
    case "google_limit":
      return "You have imported 5 times today. Try again tomorrow.";
    case "google_quota":
      return "Today's YouTube allowance is used up. Try again tomorrow.";
    case "google_off":
    case "google_failed":
      return "The import did not work. Nothing was changed. Please try again.";
    default:
      return undefined;
  }
}
