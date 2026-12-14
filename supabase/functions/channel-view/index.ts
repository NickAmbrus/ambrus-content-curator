// A channel page inside the app: POST { "channel_id": string, "list"?: "shorts" | "live" } with the person's access token.
// Answers with the channel's name, picture, about text and its newest long videos. With "list" it answers
// with the newest Shorts or live streams. Those are read only when someone asks for them.
// A fresh page costs 3 units of YouTube's daily allowance, a fresh extra list 2. Both are stored for a day.
import { adminClient, capFrom, getConfig, json, reserveQuota } from "../_shared/admin.ts";
import { channelAbout, channelListId, isChannelId, isChannelList, KEEP_DAYS, listVideos, REUSE_HOURS, shapeResults, uploadsAsSearch, type ChannelList, type SearchResult } from "../_shared/search.ts";
import { describeError, YouTubeApiError, ytGet } from "../_shared/youtube_api.ts";

/** Fresh channel pages and extra lists one person can open in a day. Stored ones do not count. */
const USER_DAILY = 60;
/** Newest entries read per list. The page shows 12 of them. */
const READ = 20;
/** The stored shape. Older entries held long videos and Shorts mixed and are read again. */
const VERSION = 2;

type Stored = { v?: number; channel?: unknown; videos?: SearchResult[]; lists?: Partial<Record<ChannelList, { videos: SearchResult[]; fetched_at: string }>> };

const fail = (status: number, reason: string) => json({ ok: false, reason }, status);
const isFresh = (at: string | undefined) => Boolean(at) && Date.now() - Date.parse(at as string) < REUSE_HOURS * 3_600_000;

/** The newest videos of one list with their lengths and chapters. Null when YouTube has no such list for the channel. */
async function readList(channelId: string, list: ChannelList, key: string | undefined): Promise<SearchResult[] | null> {
  const read = async (playlistId: string, maxResults: number) => {
    const uploads = uploadsAsSearch(await ytGet("playlistItems", { part: "snippet,contentDetails", playlistId, maxResults }, key));
    const ids = (uploads.items as { id: { videoId: string } }[]).map((i) => i.id.videoId);
    let details = null;
    if (ids.length > 0) {
      try {
        details = await ytGet("videos", { part: "contentDetails,snippet,status,player", id: ids.join(","), maxResults: 50 }, key);
      } catch (e) {
        // Without the second call the plain list still works.
        console.error(`channel-view details: ${describeError(e)}`);
      }
    }
    return shapeResults(uploads, details);
  };
  try {
    return listVideos(await read(channelListId(channelId, list), READ), list, false);
  } catch (e) {
    if (e instanceof YouTubeApiError && e.reason === "quotaExceeded") throw e;
    console.error(`channel-view ${list}: ${describeError(e)}`);
  }
  // YouTube has no such list: the channel has nothing of that kind, or the list is gone.
  // For long videos and Shorts the list of all uploads is the second try.
  if (list === "live") return [];
  try {
    return listVideos(await read(`UU${channelId.slice(2)}`, 50), list, true);
  } catch (e) {
    if (e instanceof YouTubeApiError && e.reason === "quotaExceeded") throw e;
    // A channel without public uploads answers "playlistNotFound". The page then shows no videos.
    console.error(`channel-view uploads: ${describeError(e)}`);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return fail(405, "failed");
  try {
    const admin = adminClient();
    const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim();
    if (!token) return fail(401, "signin");
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    const userId = auth?.user?.id;
    if (authError || !userId) return fail(401, "signin");

    let payload: { channel_id?: unknown; list?: unknown } | null = null;
    try {
      payload = await req.json();
    } catch {
      payload = null;
    }
    const channelId = payload?.channel_id;
    if (!isChannelId(channelId)) return fail(400, "notfound");
    const list: ChannelList = isChannelList(payload?.list) ? payload.list : "videos";

    const { data: row } = await admin.from("channel_cache").select("data, fetched_at").eq("channel_id", channelId).maybeSingle();
    let data = (row?.data ?? null) as Stored | null;
    let fetchedAt: string | undefined = row?.fetched_at;
    const current = data?.v === VERSION;
    /** What the store holds for the asked list, however old. Entries of the older shape hold a mix, so only the fitting ones count. */
    const storedList = () => {
      if (!data?.channel) return null;
      if (list === "videos") return Array.isArray(data.videos) ? (current ? data.videos : listVideos(data.videos, "videos", true)) : null;
      return data.lists?.[list]?.videos ?? null;
    };
    const answer = (videos: SearchResult[], stored: boolean) => json({ ok: true, stored, list, channel: data?.channel, videos });

    const pageFresh = current && isFresh(fetchedAt);
    if (pageFresh && list === "videos") return answer(data?.videos ?? [], true);
    if (pageFresh && isFresh(data?.lists?.[list]?.fetched_at)) return answer(data?.lists?.[list]?.videos ?? [], true);

    // At a limit, an older stored answer is better than none.
    const olderVideos = storedList();
    const older = olderVideos ? answer(olderVideos, true) : null;
    const { data: allowed } = await admin.rpc("hit_rate_limit", { p_key: `chview:${userId}`, p_window_seconds: 86_400, p_max: USER_DAILY });
    if (allowed === false) return older ?? fail(429, "limit");
    const cap = capFrom(await getConfig(admin, ["general_daily_cap"]), "general_daily_cap", 1500);
    const cost = (pageFresh ? 0 : 3) + (list === "videos" ? 0 : 2);
    if (!(await reserveQuota(admin, "general", cost, cap))) return older ?? fail(503, "limit");

    const key = Deno.env.get("YOUTUBE_API_KEY");
    try {
      if (!pageFresh) {
        const body = await ytGet("channels", { part: "snippet,contentDetails,statistics", id: channelId }, key);
        const channel = channelAbout(body.items?.[0]);
        if (!channel) return fail(404, "notfound");
        const { uploads: _uploads, ...about } = channel;
        fetchedAt = new Date().toISOString();
        data = { v: VERSION, channel: about, videos: (await readList(channelId, "videos", key)) ?? [], lists: {} };
      }
      if (list !== "videos" && data) {
        data.lists = { ...data.lists, [list]: { videos: (await readList(channelId, list, key)) ?? [], fetched_at: new Date().toISOString() } };
      }
    } catch (e) {
      console.error(`channel-view: ${describeError(e)}`);
      if (e instanceof YouTubeApiError && e.reason === "quotaExceeded") return older ?? fail(503, "limit");
      return older ?? fail(502, "youtube");
    }

    const { error: saveError } = await admin.from("channel_cache").upsert({ channel_id: channelId, data, fetched_at: fetchedAt });
    if (saveError) console.error(`channel_cache save: ${saveError.message}`);
    await admin.from("channel_cache").delete().lt("fetched_at", new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString());
    return answer((list === "videos" ? data?.videos : data?.lists?.[list]?.videos) ?? [], false);
  } catch (e) {
    console.error(`channel-view failed: ${describeError(e)}`);
    return fail(500, "failed");
  }
});
