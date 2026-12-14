// A channel page inside the app: POST { "channel_id": string } with the person's access token.
// Answers with the channel's name, picture, about text and its newest videos.
// A fresh answer costs 3 units of YouTube's daily allowance and is stored for a day.
import { adminClient, capFrom, getConfig, json, reserveQuota } from "../_shared/admin.ts";
import { channelAbout, isChannelId, KEEP_DAYS, REUSE_HOURS, shapeResults, uploadsAsSearch } from "../_shared/search.ts";
import { describeError, YouTubeApiError, ytGet } from "../_shared/youtube_api.ts";

/** Channel pages one person can open fresh in a day. Stored ones do not count. */
const USER_DAILY = 60;
/** Newest uploads read per channel. The page shows 12 of them. */
const UPLOADS = 30;

const fail = (status: number, reason: string) => json({ ok: false, reason }, status);

Deno.serve(async (req) => {
  if (req.method !== "POST") return fail(405, "failed");
  try {
    const admin = adminClient();
    const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim();
    if (!token) return fail(401, "signin");
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    const userId = auth?.user?.id;
    if (authError || !userId) return fail(401, "signin");

    let payload: { channel_id?: unknown } | null = null;
    try {
      payload = await req.json();
    } catch {
      payload = null;
    }
    const channelId = payload?.channel_id;
    if (!isChannelId(channelId)) return fail(400, "notfound");

    const { data: stored } = await admin.from("channel_cache").select("data, fetched_at").eq("channel_id", channelId).maybeSingle();
    if (stored && Date.now() - Date.parse(stored.fetched_at) < REUSE_HOURS * 3_600_000) return json({ ok: true, stored: true, ...stored.data });
    // At a limit, an older stored answer is better than none.
    const older = stored ? json({ ok: true, stored: true, ...stored.data }) : null;

    const { data: allowed } = await admin.rpc("hit_rate_limit", { p_key: `chview:${userId}`, p_window_seconds: 86_400, p_max: USER_DAILY });
    if (allowed === false) return older ?? fail(429, "limit");
    const cap = capFrom(await getConfig(admin, ["general_daily_cap"]), "general_daily_cap", 1500);
    if (!(await reserveQuota(admin, "general", 3, cap))) return older ?? fail(503, "limit");

    const key = Deno.env.get("YOUTUBE_API_KEY");
    let channel;
    try {
      const body = await ytGet("channels", { part: "snippet,contentDetails,statistics", id: channelId }, key);
      channel = channelAbout(body.items?.[0]);
    } catch (e) {
      console.error(`channel-view: ${describeError(e)}`);
      if (e instanceof YouTubeApiError && e.reason === "quotaExceeded") return older ?? fail(503, "limit");
      return older ?? fail(502, "youtube");
    }
    if (!channel) return fail(404, "notfound");

    // The newest uploads, then their lengths and chapters. Without the second call the plain list still works.
    let videos: ReturnType<typeof shapeResults> = [];
    if (channel.uploads) {
      try {
        const uploads = uploadsAsSearch(await ytGet("playlistItems", { part: "snippet,contentDetails", playlistId: channel.uploads, maxResults: UPLOADS }, key));
        const ids = (uploads.items as { id: { videoId: string } }[]).map((i) => i.id.videoId);
        let details = null;
        if (ids.length > 0) {
          try {
            details = await ytGet("videos", { part: "contentDetails,snippet,status,player", id: ids.join(","), maxResults: 50 }, key);
          } catch (e) {
            console.error(`channel-view details: ${describeError(e)}`);
          }
        }
        videos = shapeResults(uploads, details);
      } catch (e) {
        // A channel without public uploads answers "playlistNotFound". The page then shows no videos.
        console.error(`channel-view uploads: ${describeError(e)}`);
      }
    }

    const { uploads: _uploads, ...about } = channel;
    const data = { channel: about, videos };
    const { error: saveError } = await admin.from("channel_cache").upsert({ channel_id: channelId, data, fetched_at: new Date().toISOString() });
    if (saveError) console.error(`channel_cache save: ${saveError.message}`);
    await admin.from("channel_cache").delete().lt("fetched_at", new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString());
    return json({ ok: true, stored: false, ...data });
  } catch (e) {
    console.error(`channel-view failed: ${describeError(e)}`);
    return fail(500, "failed");
  }
});
