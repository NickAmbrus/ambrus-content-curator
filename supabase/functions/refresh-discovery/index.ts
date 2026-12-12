// Hourly: topic searches, channels featured by followed channels, and (when
// switched on) regional trending. Each part is independent of the others.
import {
  type Admin,
  adminClient,
  capFrom,
  chunk,
  fetchAll,
  finishJob,
  getConfig,
  json,
  rejectUnlessCron,
  reserveQuota,
  startJob,
} from "../_shared/admin.ts";
import { ensureSources, insertItems, itemIdsFor, type NewItem, upsertChannels } from "../_shared/catalog.ts";
import { thumbnailFor, VIDEO_ID_RE } from "../_shared/feed.ts";
import { DAY_MS, HOUR_MS, isStale } from "../_shared/schedule.ts";
import { cleanTitle, decodeEntities } from "../_shared/text.ts";
import { type ChannelFacts, channelFacts, featuredChannelIds } from "../_shared/video.ts";
import { describeError, YouTubeApiError, ytGet } from "../_shared/youtube_api.ts";

const JOB = "refresh-discovery";
const BUDGET_MS = 45_000;
const MAX_TOPICS = 4;
const MAX_SIMILAR_SOURCES = 10;
const MAX_FEATURED = 8;
const MAX_REGIONS = 5;

const apiKey = () => Deno.env.get("YOUTUBE_API_KEY");

interface Found {
  videoId: string;
  channelId: string;
  channelTitle: string;
  title: string;
  publishedAt: string;
}

async function runsByKey(admin: Admin, kind: string): Promise<Map<string, string>> {
  const rows = await fetchAll<{ key: string; fetched_at: string }>((from, to) =>
    admin.from("discovery_runs").select("key, fetched_at").eq("kind", kind).order("key").range(from, to)
  );
  return new Map(rows.map((r) => [r.key, r.fetched_at]));
}

/** Ids of the people who have discovery switched on. */
async function discoveryUsers(admin: Admin): Promise<Set<string>> {
  const rows = await fetchAll<{ user_id: string }>((from, to) =>
    admin.from("profiles").select("user_id").neq("discovery", "off").order("user_id").range(from, to)
  );
  return new Set(rows.map((r) => r.user_id));
}

/** Store the videos and their channels, then make them the list for (kind, key). */
async function publishList(admin: Admin, kind: "topic" | "trending", key: string, found: Found[]): Promise<number> {
  const unique = [...new Map(found.map((f) => [f.videoId, f])).values()];
  if (unique.length > 0) {
    const sources = await ensureSources(
      admin,
      unique.map((f) => ({ external_id: f.channelId, title: f.channelTitle })),
    );
    const rows: NewItem[] = [];
    for (const f of unique) {
      const source_id = sources.get(f.channelId);
      if (!source_id) continue;
      rows.push({
        source_id,
        external_id: f.videoId,
        title: f.title,
        thumbnail_url: thumbnailFor(f.videoId),
        published_at: f.publishedAt,
        rss_short: false,
      });
    }
    await insertItems(admin, rows);
    const ids = await itemIdsFor(admin, unique.map((f) => f.videoId));
    const fetched_at = new Date().toISOString();
    const list = unique
      .map((f) => ids.get(f.videoId))
      .filter((id): id is string => Boolean(id))
      .map((item_id, rank) => ({ kind, key, item_id, rank, fetched_at }));
    if (list.length > 0) {
      // Write the new list first and drop the leftovers after, so the list is never empty in between.
      const up = await admin.from("discovery_items").upsert(list, { onConflict: "kind,key,item_id" });
      if (up.error) throw new Error(`discovery_items upsert: ${up.error.message}`);
      const del = await admin.from("discovery_items").delete()
        .eq("kind", kind).eq("key", key)
        .not("item_id", "in", `(${list.map((l) => l.item_id).join(",")})`);
      if (del.error) throw new Error(`discovery_items delete: ${del.error.message}`);
    }
  }
  const run = await admin.from("discovery_runs")
    .upsert({ kind, key, fetched_at: new Date().toISOString() }, { onConflict: "kind,key" });
  if (run.error) throw new Error(`discovery_runs upsert: ${run.error.message}`);
  return unique.length;
}

// deno-lint-ignore no-explicit-any
function foundFrom(videoId: unknown, snippet: any): Found | null {
  const published = Date.parse(snippet?.publishedAt ?? "");
  const channelId = snippet?.channelId;
  if (typeof videoId !== "string" || !VIDEO_ID_RE.test(videoId)) return null;
  if (typeof channelId !== "string" || !channelId || !Number.isFinite(published)) return null;
  // search.list sends titles with HTML entities (&amp;, &#39;); decoding plain text is harmless.
  return {
    videoId,
    channelId,
    channelTitle: cleanTitle(decodeEntities(snippet?.channelTitle ?? "")) || channelId,
    title: cleanTitle(decodeEntities(snippet?.title ?? "")) || "Untitled",
    publishedAt: new Date(published).toISOString(),
  };
}

const topicsReport = () => ({ due: 0, searched: 0, videos: 0, stopped: null as string | null });
const similarReport = () => ({ checked: 0, featured: 0, new_sources: 0, stopped: null as string | null });
const trendingReport = (enabled: boolean) => ({ enabled, regions: 0, videos: 0, stopped: null as string | null });

// Each part fills in the report it is handed, so the numbers survive when it stops early with an error.
async function refreshTopics(
  admin: Admin,
  users: Set<string>,
  searchCap: number,
  deadline: number,
  out: ReturnType<typeof topicsReport>,
) {
  if (users.size === 0) return out;

  const picks = await fetchAll<{ user_id: string; topic_id: string }>((from, to) =>
    admin.from("user_topics").select("user_id, topic_id").order("user_id").order("topic_id").range(from, to)
  );
  const wanted = new Set(picks.filter((p) => users.has(p.user_id)).map((p) => p.topic_id));
  if (wanted.size === 0) return out;

  const topics = await admin.from("topics").select("id, query").eq("active", true).in("id", [...wanted]);
  if (topics.error) throw new Error(`topics select: ${topics.error.message}`);
  const runs = await runsByKey(admin, "topic");
  const nowMs = Date.now();
  const due = ((topics.data ?? []) as { id: string; query: string }[])
    .filter((t) => isStale(runs.get(t.id), nowMs, DAY_MS))
    .sort((a, b) => (runs.get(a.id) ?? "").localeCompare(runs.get(b.id) ?? ""));
  out.due = due.length;

  for (const topic of due.slice(0, MAX_TOPICS)) {
    if (Date.now() >= deadline) {
      out.stopped = "time";
      break;
    }
    if (!(await reserveQuota(admin, "search", 1, searchCap))) {
      out.stopped = "search quota";
      break;
    }
    let body;
    try {
      body = await ytGet("search", {
        part: "snippet",
        type: "video",
        q: topic.query,
        order: "viewCount",
        publishedAfter: new Date(Date.now() - 7 * DAY_MS).toISOString(),
        videoEmbeddable: "true",
        safeSearch: "moderate",
        maxResults: 15,
      }, apiKey());
    } catch (e) {
      // Searches are scarce: do not burn more of them while the API is unhappy.
      out.stopped = describeError(e);
      throw new Error(`search (${topic.id}): ${describeError(e)}`);
    }
    const found: Found[] = [];
    for (const r of body.items ?? []) {
      const f = foundFrom(r?.id?.videoId, r?.snippet);
      if (f) found.push(f);
    }
    out.videos += await publishList(admin, "topic", topic.id, found);
    out.searched++;
  }
  return out;
}

async function refreshSimilar(
  admin: Admin,
  users: Set<string>,
  generalCap: number,
  deadline: number,
  out: ReturnType<typeof similarReport>,
) {
  if (users.size === 0) return out;

  const follows = await fetchAll<{ user_id: string; source_id: string }>((from, to) =>
    admin.from("follows").select("user_id, source_id").order("user_id").order("source_id").range(from, to)
  , 100_000);
  const followed = [...new Set(follows.filter((f) => users.has(f.user_id)).map((f) => f.source_id))];
  if (followed.length === 0) return out;

  const cutoff = new Date(Date.now() - 30 * DAY_MS).toISOString();
  const due: { id: string; external_id: string }[] = [];
  for (const ids of chunk(followed, 100)) {
    if (due.length >= MAX_SIMILAR_SOURCES) break;
    const { data, error } = await admin.from("sources").select("id, external_id")
      .in("id", ids).or(`similar_checked_at.is.null,similar_checked_at.lt.${cutoff}`)
      .limit(MAX_SIMILAR_SOURCES - due.length);
    if (error) throw new Error(`sources select: ${error.message}`);
    due.push(...(data ?? []));
  }

  for (const source of due) {
    if (Date.now() >= deadline) {
      out.stopped = "time";
      break;
    }
    if (!(await reserveQuota(admin, "general", 1, generalCap))) {
      out.stopped = "general quota";
      break;
    }
    let featured: string[] = [];
    try {
      const body = await ytGet("channelSections", {
        part: "contentDetails,snippet",
        channelId: source.external_id,
      }, apiKey());
      featured = featuredChannelIds(body.items ?? [], source.external_id, MAX_FEATURED);
    } catch (e) {
      if (e instanceof YouTubeApiError && !e.systemic) {
        // This one channel cannot be read (gone, hidden). Mark it checked and move on.
        await admin.from("sources").update({ similar_checked_at: new Date().toISOString() }).eq("id", source.id);
        out.checked++;
        continue;
      }
      out.stopped = describeError(e);
      throw new Error(`channelSections: ${describeError(e)}`);
    }

    const sourceIds = new Map<string, string>();
    if (featured.length > 0) {
      const known = await admin.from("sources").select("id, external_id")
        .eq("kind", "youtube_channel").in("external_id", featured);
      if (known.error) throw new Error(`sources lookup: ${known.error.message}`);
      for (const r of known.data ?? []) sourceIds.set(r.external_id, r.id);

      const unknown = featured.filter((id) => !sourceIds.has(id));
      if (unknown.length > 0) {
        if (!(await reserveQuota(admin, "general", 1, generalCap))) {
          out.stopped = "general quota";
          break;
        }
        const body = await ytGet("channels", {
          part: "snippet,contentDetails",
          id: unknown.join(","),
          maxResults: 50,
        }, apiKey());
        const facts = (body.items ?? []).map(channelFacts).filter((c: ChannelFacts | null): c is ChannelFacts => c !== null);
        const created = await upsertChannels(admin, facts);
        for (const [externalId, id] of created) sourceIds.set(externalId, id);
        out.new_sources += created.size;
      }
    }

    const similarIds = featured.map((id) => sourceIds.get(id)).filter((id): id is string => Boolean(id) && id !== source.id);
    if (similarIds.length > 0) {
      const ins = await admin.from("source_similar").upsert(
        similarIds.map((similar_source_id) => ({ source_id: source.id, similar_source_id })),
        { onConflict: "source_id,similar_source_id", ignoreDuplicates: true },
      );
      if (ins.error) throw new Error(`source_similar insert: ${ins.error.message}`);
    }
    // Channels that are no longer featured stop being suggested.
    let del = admin.from("source_similar").delete().eq("source_id", source.id);
    if (similarIds.length > 0) del = del.not("similar_source_id", "in", `(${similarIds.join(",")})`);
    const delRes = await del;
    if (delRes.error) throw new Error(`source_similar delete: ${delRes.error.message}`);

    const upd = await admin.from("sources").update({ similar_checked_at: new Date().toISOString() }).eq("id", source.id);
    if (upd.error) throw new Error(`sources update: ${upd.error.message}`);
    out.checked++;
    out.featured += similarIds.length;
  }
  return out;
}

async function refreshTrending(
  admin: Admin,
  generalCap: number,
  deadline: number,
  out: ReturnType<typeof trendingReport>,
) {
  if (!out.enabled) return out;

  const rows = await fetchAll<{ region: string }>((from, to) =>
    admin.from("profiles").select("region").eq("trending", true).order("user_id").range(from, to)
  );
  const regions = [...new Set(rows.map((r) => r.region).filter((r) => /^[A-Z]{2}$/.test(r)))];
  if (regions.length === 0) return out;
  const runs = await runsByKey(admin, "trending");
  const nowMs = Date.now();
  const due = regions
    .filter((r) => isStale(runs.get(r), nowMs, 6 * HOUR_MS))
    .sort((a, b) => (runs.get(a) ?? "").localeCompare(runs.get(b) ?? ""))
    .slice(0, MAX_REGIONS);

  const failures: string[] = [];
  for (const region of due) {
    if (Date.now() >= deadline) {
      out.stopped = "time";
      break;
    }
    if (!(await reserveQuota(admin, "general", 1, generalCap))) {
      out.stopped = "general quota";
      break;
    }
    let body;
    try {
      body = await ytGet("videos", {
        chart: "mostPopular",
        regionCode: region,
        maxResults: 20,
        part: "snippet,contentDetails,status",
      }, apiKey());
    } catch (e) {
      if (e instanceof YouTubeApiError && !e.systemic) {
        // A region YouTube has no chart for. Do not ask again for six hours.
        failures.push(`${region}: ${describeError(e)}`);
        await publishList(admin, "trending", region, []);
        continue;
      }
      out.stopped = describeError(e);
      throw new Error(`videos mostPopular (${region}): ${describeError(e)}`);
    }
    const found: Found[] = [];
    for (const r of body.items ?? []) {
      if (r?.status?.embeddable === false) continue;
      const f = foundFrom(r?.id, r?.snippet);
      if (f) found.push(f);
    }
    out.videos += await publishList(admin, "trending", region, found);
    out.regions++;
  }
  if (failures.length > 0) throw new Error(failures.join("; "));
  return out;
}

Deno.serve(async (req) => {
  const rejected = rejectUnlessCron(req);
  if (rejected) return rejected;

  const started = Date.now();
  const deadline = started + BUDGET_MS;
  let admin: Admin;
  try {
    admin = adminClient();
  } catch (e) {
    return json({ ok: false, error: describeError(e) }, 500);
  }
  const jobId = await startJob(admin, JOB);
  const detail: Record<string, unknown> = {};
  const errors: string[] = [];

  let config: Record<string, unknown> = {};
  let users = new Set<string>();
  let ready = true;
  try {
    config = await getConfig(admin, ["search_daily_cap", "general_daily_cap", "trending_enabled"]);
    users = await discoveryUsers(admin);
  } catch (e) {
    ready = false;
    errors.push(`setup: ${describeError(e)}`);
  }
  const searchCap = capFrom(config, "search_daily_cap", 80);
  const generalCap = capFrom(config, "general_daily_cap", 1500);

  if (ready) {
    const topics = detail.topics = topicsReport();
    try {
      await refreshTopics(admin, users, searchCap, deadline, topics);
    } catch (e) {
      errors.push(`topics: ${describeError(e)}`);
    }
    const similar = detail.similar = similarReport();
    try {
      await refreshSimilar(admin, users, generalCap, deadline, similar);
    } catch (e) {
      errors.push(`similar: ${describeError(e)}`);
    }
    const trending = detail.trending = trendingReport(config.trending_enabled === true);
    try {
      await refreshTrending(admin, generalCap, deadline, trending);
    } catch (e) {
      errors.push(`trending: ${describeError(e)}`);
    }
  }

  const ok = errors.length === 0;
  const full = { ...detail, discovery_users: users.size, errors, ms: Date.now() - started };
  await finishJob(admin, jobId, JOB, ok, full);
  return json({ ok, ...full }, ready ? 200 : 500);
});
