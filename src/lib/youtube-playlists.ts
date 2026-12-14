import { isoDurationSeconds, YOUTUBE_LIST_VIDEOS, YOUTUBE_LISTS, youtubeListVideos, type YoutubeListVideo } from "@/core/playlists";
import { googleConfigured } from "./google";
import type { Db } from "./supabase/server";

/* "Import my YouTube playlists": with the short-lived permission from Google sign-in, the app reads the
   person's own playlists once and stores a copy. It never writes to YouTube and keeps no Google token.
   Every request costs 1 unit of YouTube's daily allowance. One import stays under about 210 units. */

const API = "https://www.googleapis.com/youtube/v3";
const GENERAL_CAP = Number(process.env.YOUTUBE_GENERAL_CAP ?? 8000);

/** Who sees the import button. Until the row `youtube_playlists_enabled` in `app_config` is true, only the owner does. */
export async function youtubePlaylistsOn(admin: Db, userId: string): Promise<boolean> {
  if (!googleConfigured()) return false;
  if (process.env.OWNER_USER_ID && userId === process.env.OWNER_USER_ID) return true;
  const { data } = await admin.from("app_config").select("value").eq("key", "youtube_playlists_enabled").maybeSingle();
  return data?.value === true;
}

export type YoutubeImport =
  | { ok: true; lists: number; videos: number; more: number; partial: boolean }
  | { ok: false; reason: "quota" | "failed" };

async function reserve(admin: Db, n: number): Promise<boolean> {
  const { data, error } = await admin.rpc("reserve_quota", { p_bucket: "general", p_n: n, p_cap: GENERAL_CAP });
  return !error && data === true;
}

async function get(token: string, path: string, params: Record<string, string>): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    return res.ok ? ((await res.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The videos of one playlist with their lengths. Null when the allowance ran out or YouTube refused. */
async function readList(admin: Db, token: string, playlistId: string): Promise<(YoutubeListVideo & { duration: number | null })[] | null> {
  const videos: YoutubeListVideo[] = [];
  let pageToken = "";
  for (let page = 0; page < YOUTUBE_LIST_VIDEOS / 50; page++) {
    if (!(await reserve(admin, 1))) return null;
    const body = await get(token, "playlistItems", { part: "snippet,contentDetails", playlistId, maxResults: "50", ...(pageToken ? { pageToken } : {}) });
    if (!body) {
      if (page === 0) return null;
      break;
    }
    for (const v of youtubeListVideos(body.items)) if (!videos.some((x) => x.id === v.id)) videos.push(v);
    pageToken = typeof body.nextPageToken === "string" ? body.nextPageToken : "";
    if (!pageToken) break;
  }
  const durations = new Map<string, number | null>();
  for (let i = 0; i < videos.length; i += 50) {
    if (!(await reserve(admin, 1))) break;
    const body = await get(token, "videos", { part: "contentDetails", id: videos.slice(i, i + 50).map((v) => v.id).join(","), maxResults: "50" });
    for (const item of (body?.items as { id?: string; contentDetails?: { duration?: string } }[] | undefined) ?? []) {
      if (item.id) durations.set(item.id, isoDurationSeconds(item.contentDetails?.duration));
    }
  }
  return videos.slice(0, YOUTUBE_LIST_VIDEOS).map((v) => ({ ...v, duration: durations.get(v.id) ?? null }));
}

/**
 * Reads the person's playlists and liked videos from YouTube and stores them as copies. A copy that exists
 * already is replaced. A copy whose playlist is gone from YouTube is removed.
 */
export async function importYoutubePlaylists(admin: Db, userId: string, token: string): Promise<YoutubeImport> {
  if (!(await reserve(admin, 2))) return { ok: false, reason: "quota" };
  const [mine, channel] = await Promise.all([
    get(token, "playlists", { part: "snippet,contentDetails", mine: "true", maxResults: "50" }),
    get(token, "channels", { part: "contentDetails", mine: "true" }),
  ]);
  if (!mine) return { ok: false, reason: "failed" };

  const found: { id: string; name: string }[] = [];
  const likes = (channel?.items as { contentDetails?: { relatedPlaylists?: { likes?: string } } }[] | undefined)?.[0]?.contentDetails?.relatedPlaylists?.likes;
  if (typeof likes === "string" && /^[\w-]{2,64}$/.test(likes)) found.push({ id: likes, name: "Liked on YouTube" });
  for (const item of (mine.items as { id?: string; snippet?: { title?: string } }[] | undefined) ?? []) {
    const name = String(item.snippet?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 150);
    if (typeof item.id === "string" && /^[\w-]{2,64}$/.test(item.id) && name && !found.some((f) => f.id === item.id)) found.push({ id: item.id, name });
  }
  const total = typeof (mine.pageInfo as { totalResults?: number } | undefined)?.totalResults === "number" ? (mine.pageInfo as { totalResults: number }).totalResults : found.length;
  const wanted = found.slice(0, YOUTUBE_LISTS);
  const more = Math.max(0, Math.max(total + (likes ? 1 : 0), found.length) - wanted.length);

  let lists = 0;
  let videos = 0;
  let partial = false;
  const kept: string[] = [];
  const now = new Date().toISOString();
  // Five playlists at a time keeps the whole import well inside a minute.
  for (let i = 0; i < wanted.length; i += 5) {
    const batch = wanted.slice(i, i + 5);
    const read = await Promise.all(batch.map((l) => readList(admin, token, l.id)));
    for (const [k, list] of batch.entries()) {
      const items = read[k];
      if (items === null) {
        // Not read this time. The copy from an earlier import stays as it is.
        partial = true;
        kept.push(list.id);
        continue;
      }
      if (items.length === 0 && list.name === "Liked on YouTube") continue;
      const { data: existing } = await admin.from("playlists").select("id").eq("user_id", userId).eq("youtube_id", list.id).maybeSingle();
      let playlistId = existing?.id;
      if (playlistId) {
        await admin.from("playlists").update({ name: list.name, imported_at: now }).eq("id", playlistId);
        await admin.from("playlist_items").delete().eq("playlist_id", playlistId);
      } else {
        const { data: made, error } = await admin.from("playlists").insert({ user_id: userId, name: list.name, kind: "youtube", youtube_id: list.id, imported_at: now }).select("id").single();
        if (error || !made) continue;
        playlistId = made.id;
      }
      kept.push(list.id);
      if (items.length > 0) {
        const fallback = Date.now();
        const { error } = await admin.from("playlist_items").insert(
          items.map((v, n) => ({
            playlist_id: playlistId as string,
            user_id: userId,
            video_id: v.id,
            title: v.title,
            channel_title: v.channel,
            channel_id: v.channelId,
            published_at: v.publishedAt,
            duration_seconds: v.duration,
            description: v.description,
            // Without a date from YouTube the order of the playlist is kept: first video, newest stamp.
            added_at: v.addedAt ?? new Date(fallback - n * 1000).toISOString(),
          })),
        );
        if (error) continue;
      }
      lists += 1;
      videos += items.length;
    }
  }

  // Copies of playlists that are gone from YouTube are removed, but only when the whole list was read.
  if (!partial && found.length <= YOUTUBE_LISTS) {
    const { data: copies } = await admin.from("playlists").select("id, youtube_id").eq("user_id", userId).eq("kind", "youtube");
    const gone = (copies ?? []).filter((c) => c.youtube_id && !kept.includes(c.youtube_id)).map((c) => c.id);
    if (gone.length > 0) await admin.from("playlists").delete().in("id", gone);
  }
  return { ok: true, lists, videos, more, partial };
}
