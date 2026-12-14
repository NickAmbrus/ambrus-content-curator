import type { Chapter } from "./types";

/**
 * Playlists inside the app. Two come ready made, the rest are named by the reader.
 * They are stored in the app only: nothing here reads or changes playlists on YouTube.
 */

export const PLAYLIST_LIMIT = 30;
export const PLAYLIST_VIDEOS = 500;
export const PLAYLIST_NAME_MAX = 40;

export type PlaylistKind = "later" | "liked" | "custom";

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
  return { id: r.id, title, channel: String(r.channel ?? "").trim().slice(0, 200), publishedAt: published, duration, description, chapters: chapters.length ? chapters : null };
}

/** "1 video", "12 videos". */
export function videosLabel(n: number): string {
  return `${n} ${n === 1 ? "video" : "videos"}`;
}

/** Watch later first, Liked videos second, then the reader's own lists by name. */
export function sortPlaylists<T extends { kind: string; name: string }>(lists: T[]): T[] {
  const rank = (kind: string) => (kind === "later" ? 0 : kind === "liked" ? 1 : 2);
  return [...lists].sort((a, b) => rank(a.kind) - rank(b.kind) || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}
