// "Import my YouTube subscriptions": POST { "google_token": string } with the person's
// access token of this app as a Bearer token. The Google token is used for one thing,
// reading the list of subscriptions, and is never stored or logged.
import { adminClient, capFrom, chunk, getConfig, json, reserveQuota } from "../_shared/admin.ts";
import { upsertChannels } from "../_shared/catalog.ts";
import { IMPORTS_PER_DAY, MAX_PAGES, planImport, type Subscription, subscriptionChannels } from "../_shared/subscriptions.ts";
import { type ChannelFacts, channelFacts } from "../_shared/video.ts";
import { describeError, YouTubeApiError, ytGet } from "../_shared/youtube_api.ts";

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

    let payload: { google_token?: unknown } | null = null;
    try {
      payload = await req.json();
    } catch {
      payload = null;
    }
    const googleToken = typeof payload?.google_token === "string" ? payload.google_token.trim() : "";
    if (!googleToken || googleToken.length > 4096) return fail(400, "failed");

    const config = await getConfig(admin, ["google_import_enabled", "general_daily_cap"]);
    if (config.google_import_enabled !== true) return fail(403, "off");
    const cap = capFrom(config, "general_daily_cap", 1500);

    const { data: allowed } = await admin.rpc("hit_rate_limit", { p_key: `gimport:${userId}`, p_window_seconds: 86_400, p_max: IMPORTS_PER_DAY });
    if (allowed === false) return fail(429, "limit");

    // 1. The person's subscriptions, 50 a page.
    const subs: Subscription[] = [];
    let pageToken = "";
    for (let page = 0; page < MAX_PAGES; page++) {
      if (!(await reserveQuota(admin, "general", 1, cap))) return fail(503, "quota");
      let body;
      try {
        body = await ytGet("subscriptions", { part: "snippet", mine: true, maxResults: 50, order: "alphabetical", ...(pageToken ? { pageToken } : {}) }, { bearer: googleToken });
      } catch (e) {
        console.error(`import-subscriptions list: ${describeError(e)}`);
        if (e instanceof YouTubeApiError && (e.status === 401 || e.status === 403) && e.reason !== "quotaExceeded") return fail(403, "google");
        return fail(502, "youtube");
      }
      subs.push(...subscriptionChannels(body));
      pageToken = typeof body?.nextPageToken === "string" ? body.nextPageToken : "";
      if (!pageToken) break;
    }

    // 2. What is followed already, and how much room is left.
    const mine = await admin.from("follows").select("sources(external_id)").eq("user_id", userId);
    if (mine.error) throw new Error(`follows read: ${mine.error.message}`);
    const followed = new Set<string>();
    for (const row of (mine.data ?? []) as { sources: { external_id: string } | { external_id: string }[] | null }[]) {
      const source = Array.isArray(row.sources) ? row.sources[0] : row.sources;
      if (source?.external_id) followed.add(source.external_id);
    }
    const plan = planImport(subs, followed, mine.data?.length ?? 0);
    const wanted = plan.follow.map((s) => s.channelId);

    // 3. Channels the app does not know yet get their details from YouTube, 50 per call.
    const sourceIds = new Map<string, string>();
    for (const ids of chunk(wanted, 200)) {
      const known = await admin.from("sources").select("id, external_id").eq("kind", "youtube_channel").in("external_id", ids);
      if (known.error) throw new Error(`sources read: ${known.error.message}`);
      for (const r of known.data ?? []) sourceIds.set(r.external_id, r.id);
    }
    let missed = 0;
    const now = new Date().toISOString();
    for (const ids of chunk(wanted.filter((id) => !sourceIds.has(id)), 50)) {
      if (!(await reserveQuota(admin, "general", 1, cap))) {
        missed += ids.length;
        continue;
      }
      try {
        const body = await ytGet("channels", { part: "snippet,contentDetails", id: ids.join(","), maxResults: 50 }, Deno.env.get("YOUTUBE_API_KEY"));
        const facts = ((body.items ?? []) as unknown[]).map((c) => channelFacts(c)).filter((c): c is ChannelFacts => c !== null);
        const made = await upsertChannels(admin, facts, { next_fetch_at: now });
        for (const [external, id] of made) sourceIds.set(external, id);
        missed += ids.length - made.size;
      } catch (e) {
        console.error(`import-subscriptions channels: ${describeError(e)}`);
        missed += ids.length;
      }
    }

    // 4. Follow them, and have their videos fetched soon.
    const rows = wanted.filter((id) => sourceIds.has(id)).map((id) => ({ user_id: userId, source_id: sourceIds.get(id)! }));
    let added = 0;
    for (const part of chunk(rows, 50)) {
      const { data, error } = await admin.from("follows").upsert(part, { onConflict: "user_id,source_id", ignoreDuplicates: true }).select("source_id");
      if (error) {
        console.error(`import-subscriptions follow: ${error.message}`);
        continue;
      }
      added += data?.length ?? 0;
      await admin.from("sources").update({ next_fetch_at: now }).in("id", part.map((r) => r.source_id)).gt("next_fetch_at", now);
    }

    return json({ ok: true, found: plan.follow.length + plan.already + plan.overLimit, added, already: plan.already, over_limit: plan.overLimit, missed });
  } catch (e) {
    console.error(`import-subscriptions failed: ${describeError(e)}`);
    return fail(500, "failed");
  }
});
