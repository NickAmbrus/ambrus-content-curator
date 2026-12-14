import type { ChannelList, ChannelView, SearchChannel, SearchResult } from "@/core/search";
import type { Db } from "./supabase/server";

export type YoutubeSearch =
  | { ok: true; results: SearchResult[]; channels: SearchChannel[] }
  | { ok: false; reason: "limit" | "signin" | "failed"; message: string };

/**
 * Ask the server function for a YouTube search. It answers from its store when
 * the same words were searched in the last day, so only a new search uses the
 * daily allowance.
 */
export async function youtubeSearch(supabase: Db, q: string): Promise<YoutubeSearch> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!token || !base) return { ok: false, reason: "signin", message: "Please sign in again." };
  try {
    const res = await fetch(`${base}/functions/v1/search-youtube`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ q }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string; error?: string; results?: SearchResult[]; channels?: SearchChannel[] } | null;
    if (body?.ok && Array.isArray(body.results)) return { ok: true, results: body.results, channels: Array.isArray(body.channels) ? body.channels : [] };
    const reason = body?.reason === "limit" || body?.reason === "signin" ? body.reason : "failed";
    return { ok: false, reason, message: body?.error ?? "The search did not work. Please try again." };
  } catch {
    return { ok: false, reason: "failed", message: "YouTube did not answer in time. Please try again." };
  }
}

export type ChannelAnswer = ({ ok: true } & ChannelView) | { ok: false; reason: "limit" | "signin" | "notfound" | "failed" };

/**
 * Ask the server function for a channel page with its newest long videos, or with its Shorts or live streams
 * when `list` names them. It answers from its store when the same part was opened in the last day.
 */
export async function channelView(supabase: Db, channelId: string, list: ChannelList = "videos"): Promise<ChannelAnswer> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!token || !base) return { ok: false, reason: "signin" };
  try {
    const res = await fetch(`${base}/functions/v1/channel-view`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(list === "videos" ? { channel_id: channelId } : { channel_id: channelId, list }),
      signal: AbortSignal.timeout(25_000),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as ({ ok?: boolean; reason?: string; list?: string } & Partial<ChannelView>) | null;
    if (body?.ok && body.channel && Array.isArray(body.videos)) {
      // An answer without `list` comes from the older server function: long videos and Shorts mixed. Only the fitting ones are kept.
      const videos = body.list ? body.videos : list === "live" ? [] : body.videos.filter((v) => v.isShort === (list === "shorts"));
      return { ok: true, channel: body.channel, videos };
    }
    const reason = body?.reason === "limit" || body?.reason === "signin" || body?.reason === "notfound" ? body.reason : "failed";
    return { ok: false, reason };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
