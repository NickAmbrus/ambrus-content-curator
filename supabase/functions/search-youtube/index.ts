// "Search YouTube": POST { "q": string } with the person's access token as a Bearer token.
// One new search costs 100 units of YouTube's daily allowance plus 1 for the details.
// A stored answer younger than a day is returned for free.
import { adminClient, capFrom, getConfig, json, reserveQuota } from "../_shared/admin.ts";
import { KEEP_DAYS, normalizeQuery, REUSE_HOURS, SEARCH_FETCH, searchIds, shapeChannels, shapeResults, USER_DAILY } from "../_shared/search.ts";
import { describeError, YouTubeApiError, ytGet } from "../_shared/youtube_api.ts";

const TEXT = {
  signIn: "Please sign in again and retry.",
  empty: "Type what you are looking for.",
  userLimit: `You have started ${USER_DAILY} new searches today. Searches you already ran still open.`,
  quota: "Today's YouTube searches are used up. They come back tomorrow morning.",
  youtubeDown: "YouTube did not answer just now. Please try again in a few minutes.",
  failed: "Something went wrong on our side. Please try again in a few minutes.",
};
const fail = (status: number, reason: string, error: string) => json({ ok: false, reason, error }, status);

Deno.serve(async (req) => {
  if (req.method !== "POST") return fail(405, "failed", "Use POST.");
  try {
    const admin = adminClient();
    const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim();
    if (!token) return fail(401, "signin", TEXT.signIn);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    const userId = auth?.user?.id;
    if (authError || !userId) return fail(401, "signin", TEXT.signIn);

    let payload: unknown = null;
    try {
      payload = await req.json();
    } catch {
      payload = null;
    }
    const q = normalizeQuery((payload as { q?: unknown } | null)?.q);
    if (!q) return fail(400, "failed", TEXT.empty);

    const { data: stored } = await admin.from("search_cache").select("results, channels, fetched_at").eq("query", q).maybeSingle();
    if (stored && Date.now() - Date.parse(stored.fetched_at) < REUSE_HOURS * 3_600_000) {
      return json({ ok: true, stored: true, results: stored.results, channels: stored.channels ?? [] });
    }

    const { data: allowed } = await admin.rpc("hit_rate_limit", { p_key: `ytsearch:${userId}`, p_window_seconds: 86_400, p_max: USER_DAILY });
    // At a limit, an older stored answer is better than none.
    const older = stored ? json({ ok: true, stored: true, results: stored.results, channels: stored.channels ?? [] }) : null;
    if (allowed === false) return older ?? fail(429, "limit", TEXT.userLimit);

    const config = await getConfig(admin, ["search_daily_cap", "general_daily_cap"]);
    if (!(await reserveQuota(admin, "search", 1, capFrom(config, "search_daily_cap", 80)))) return older ?? fail(503, "limit", TEXT.quota);

    let searchBody: unknown;
    try {
      searchBody = await ytGet("search", { part: "snippet", q, type: "video,channel", safeSearch: "moderate", maxResults: SEARCH_FETCH }, Deno.env.get("YOUTUBE_API_KEY"));
    } catch (e) {
      console.error(`search-youtube: ${describeError(e)}`);
      if (e instanceof YouTubeApiError && e.reason === "quotaExceeded") return fail(503, "limit", TEXT.quota);
      return fail(502, "failed", TEXT.youtubeDown);
    }

    // Durations, Shorts and chapters need one more call. Without it the plain answer still works.
    let videosBody: unknown = null;
    const ids = searchIds(searchBody);
    if (ids.length > 0 && (await reserveQuota(admin, "general", 1, capFrom(config, "general_daily_cap", 1500)))) {
      try {
        videosBody = await ytGet("videos", { part: "contentDetails,snippet,status,player", id: ids.join(","), maxResults: 50 }, Deno.env.get("YOUTUBE_API_KEY"));
      } catch (e) {
        console.error(`search-youtube details: ${describeError(e)}`);
      }
    }

    const results = shapeResults(searchBody, videosBody);
    const channels = shapeChannels(searchBody);
    const { error: saveError } = await admin.from("search_cache").upsert({ query: q, results, channels, fetched_at: new Date().toISOString() });
    if (saveError) console.error(`search_cache save: ${saveError.message}`);
    await admin.from("search_cache").delete().lt("fetched_at", new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString());
    return json({ ok: true, stored: false, results, channels });
  } catch (e) {
    console.error(`search-youtube failed: ${describeError(e)}`);
    return fail(500, "failed", TEXT.failed);
  }
});
