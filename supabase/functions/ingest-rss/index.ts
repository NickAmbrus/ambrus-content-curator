// Reads the public channel feeds of every source that is due and stores new videos.
// Called every two minutes by the database scheduler with the shared secret.
import {
  type Admin,
  adminClient,
  capFrom,
  finishJob,
  getConfig,
  json,
  rejectUnlessCron,
  reserveQuota,
  sleep,
  startJob,
} from "../_shared/admin.ts";
import { insertItems, type NewItem } from "../_shared/catalog.ts";
import {
  MAX_ITEM_AGE_DAYS,
  newestPublishedMs,
  parseFeed,
  recentEntries,
  thumbnailFor,
  VIDEO_ID_RE,
} from "../_shared/feed.ts";
import { backoffDelayMs, DAY_MS, MINUTE_MS, nextFetchDelayMs } from "../_shared/schedule.ts";
import { cleanTitle } from "../_shared/text.ts";
import { describeError, ytGet } from "../_shared/youtube_api.ts";

const JOB = "ingest-rss";
const BATCH = 12;
const BUDGET_MS = 40_000;
const SPACING_MS = 300;
const FETCH_TIMEOUT_MS = 10_000;
const USER_AGENT = "AmbrusContentCurator/1.0 (feed reader)";
const FALLBACK_AFTER_FAILS = 3;
/** Older uploads are fetched once per followed channel: this far back, this many at most, this many channels per run. */
const BACKFILL_DAYS = 90;
const BACKFILL_MAX = 50;
const BACKFILL_PER_RUN = 4;

interface Source {
  id: string;
  external_id: string;
  title: string;
  uploads_playlist_id: string | null;
  fail_count: number;
}

interface Counts {
  due: number;
  checked: number;
  fetched: number;
  failed: number;
  new_items: number;
  fallback_used: number;
  fallback_skipped_quota: number;
  backfilled: number;
  backfill_items: number;
  left_for_next_run: number;
  statuses: Record<string, number>;
  errors: string[];
}

async function fetchFeed(channelId: string, timeoutMs: number): Promise<{ status: number; text: string }> {
  try {
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
      { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(timeoutMs) },
    );
    const text = await res.text();
    return { status: res.status, text };
  } catch {
    return { status: 0, text: "" }; // timeout or network error
  }
}

async function fallbackFromApi(admin: Admin, source: Source, nowMs: number, maxResults = 15, maxAgeDays = MAX_ITEM_AGE_DAYS): Promise<number> {
  const body = await ytGet(
    "playlistItems",
    { part: "snippet,contentDetails", maxResults, playlistId: source.uploads_playlist_id! },
    Deno.env.get("YOUTUBE_API_KEY"),
  );
  const cutoff = nowMs - maxAgeDays * DAY_MS;
  const rows: NewItem[] = [];
  for (const it of body.items ?? []) {
    const videoId = it?.contentDetails?.videoId;
    const published = Date.parse(it?.contentDetails?.videoPublishedAt ?? "");
    if (typeof videoId !== "string" || !VIDEO_ID_RE.test(videoId)) continue;
    if (!Number.isFinite(published) || published < cutoff) continue; // private, deleted or old
    rows.push({
      source_id: source.id,
      external_id: videoId,
      title: cleanTitle(it?.snippet?.title) || "Untitled",
      thumbnail_url: thumbnailFor(videoId),
      published_at: new Date(published).toISOString(),
      rss_short: false,
    });
  }
  return await insertItems(admin, rows);
}

async function handleSource(admin: Admin, source: Source, counts: Counts, deadline: number, cap: () => Promise<number>) {
  const timeout = Math.max(1_000, Math.min(FETCH_TIMEOUT_MS, deadline - Date.now()));
  const { status, text } = await fetchFeed(source.external_id, timeout);
  const feed = status === 200 ? parseFeed(text) : null;
  const nowMs = Date.now();
  // A 200 that is not a feed (an error page) is recorded as a failure with status 200.
  counts.statuses[String(status)] = (counts.statuses[String(status)] ?? 0) + 1;

  if (feed) {
    const rows: NewItem[] = recentEntries(feed.entries, nowMs).map((e) => ({
      source_id: source.id,
      external_id: e.videoId,
      title: e.title,
      thumbnail_url: e.thumbnailUrl,
      published_at: e.publishedAt,
      rss_short: e.rssShort,
    }));
    counts.new_items += await insertItems(admin, rows);
    const update: Record<string, unknown> = {
      last_fetched_at: new Date(nowMs).toISOString(),
      last_status: 200,
      fail_count: 0,
      next_fetch_at: new Date(nowMs + nextFetchDelayMs(newestPublishedMs(feed.entries), nowMs)).toISOString(),
    };
    if (feed.title) update.title = feed.title;
    const { error } = await admin.from("sources").update(update).eq("id", source.id);
    if (error) throw new Error(`sources update: ${error.message}`);
    counts.fetched++;
    return;
  }

  // Anything else is "try again later". A 404 here does NOT mean the channel is
  // gone: this endpoint has outages lasting hours that answer 404 or 500.
  const failCount = (source.fail_count ?? 0) + 1;
  const { error } = await admin.from("sources").update({
    fail_count: failCount,
    last_status: status,
    next_fetch_at: new Date(nowMs + backoffDelayMs(source.fail_count ?? 0)).toISOString(),
  }).eq("id", source.id);
  if (error) throw new Error(`sources update: ${error.message}`);
  counts.failed++;

  if (failCount >= FALLBACK_AFTER_FAILS && source.uploads_playlist_id) {
    if (!(await reserveQuota(admin, "general", 1, await cap()))) {
      counts.fallback_skipped_quota++;
      return;
    }
    counts.new_items += await fallbackFromApi(admin, source, nowMs);
    counts.fallback_used++;
  }
}

Deno.serve(async (req) => {
  const rejected = rejectUnlessCron(req);
  if (rejected) return rejected;

  const started = Date.now();
  const deadline = started + BUDGET_MS;
  const counts: Counts = {
    due: 0, checked: 0, fetched: 0, failed: 0, new_items: 0, fallback_used: 0,
    fallback_skipped_quota: 0, backfilled: 0, backfill_items: 0, left_for_next_run: 0, statuses: {}, errors: [],
  };
  let admin: Admin;
  try {
    admin = adminClient();
  } catch (e) {
    return json({ ok: false, error: describeError(e) }, 500);
  }
  const jobId = await startJob(admin, JOB);
  let ok = true;
  let fatal = false;

  try {
    const { data, error } = await admin.rpc("sources_due", { p_limit: BATCH });
    if (error) throw new Error(`sources_due: ${error.message}`);
    const due = (data ?? []) as Source[];
    counts.due = due.length;

    let capValue: number | null = null;
    const cap = async () => {
      if (capValue === null) {
        capValue = capFrom(await getConfig(admin, ["general_daily_cap"]), "general_daily_cap", 1500);
      }
      return capValue;
    };

    for (let i = 0; i < due.length; i++) {
      if (Date.now() >= deadline - 1_000) {
        counts.left_for_next_run = due.length - i;
        break;
      }
      if (i > 0) await sleep(SPACING_MS);
      counts.checked++;
      try {
        await handleSource(admin, due[i], counts, deadline, cap);
      } catch (e) {
        ok = false;
        if (counts.errors.length < 10) counts.errors.push(`${due[i].external_id}: ${describeError(e)}`);
        // Do not let one broken row block the queue: look at it again in 15 minutes.
        await admin.from("sources")
          .update({ next_fetch_at: new Date(Date.now() + 15 * MINUTE_MS).toISOString() })
          .eq("id", due[i].id)
          .lte("next_fetch_at", new Date().toISOString());
      }
    }

    // With time left: older uploads for followed channels that have none yet. One API unit each.
    if (Date.now() < deadline - 12_000) {
      const { data: todo, error: todoError } = await admin.rpc("sources_to_backfill", { p_limit: BACKFILL_PER_RUN });
      if (todoError) throw new Error(`sources_to_backfill: ${todoError.message}`);
      for (const source of (todo ?? []) as Source[]) {
        if (Date.now() >= deadline - 8_000) break;
        if (!(await reserveQuota(admin, "general", 1, await cap()))) break;
        try {
          counts.backfill_items += await fallbackFromApi(admin, source, Date.now(), BACKFILL_MAX, BACKFILL_DAYS);
          counts.backfilled++;
        } catch (e) {
          if (counts.errors.length < 10) counts.errors.push(`backfill ${source.external_id}: ${describeError(e)}`);
        }
        // Marked either way, so a channel whose list cannot be read does not use a unit on every run.
        await admin.from("sources").update({ backfilled_at: new Date().toISOString() }).eq("id", source.id);
      }
    }
  } catch (e) {
    ok = false;
    fatal = true;
    counts.errors.push(describeError(e));
  }

  const detail = { ...counts, ms: Date.now() - started };
  await finishJob(admin, jobId, JOB, ok, detail);
  return json({ ok, ...detail }, fatal ? 500 : 200);
});
