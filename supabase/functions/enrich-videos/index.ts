// Fills in what the feed does not say about a video (length, Short or not, live,
// embeddable) and keeps channel details fresh. One API unit per task per run.
import {
  type Admin,
  adminClient,
  capFrom,
  chunk,
  finishJob,
  getConfig,
  json,
  rejectUnlessCron,
  reserveQuota,
  startJob,
} from "../_shared/admin.ts";
import { DAY_MS, HOUR_MS } from "../_shared/schedule.ts";
import { channelFacts, EMBED_BOX, videoFacts } from "../_shared/video.ts";
import { describeError, ytGet } from "../_shared/youtube_api.ts";

const JOB = "enrich-videos";
const BATCH = 50;
const MAX_ATTEMPTS = 5;

interface ItemRow {
  id: string;
  external_id: string;
  rss_short: boolean;
  enrich_attempts: number;
}

interface SourceRow {
  id: string;
  external_id: string;
  thumbnail_url: string | null;
  refreshed_at: string;
  created_at: string;
}

/** Run row updates ten at a time. Returns the number that failed. */
async function runUpdates(tasks: (() => PromiseLike<{ error: { message: string } | null }>)[]): Promise<string[]> {
  const errors: string[] = [];
  for (const group of chunk(tasks, 10)) {
    const results = await Promise.all(group.map((t) => t()));
    for (const r of results) if (r.error) errors.push(r.error.message);
  }
  return errors;
}

async function enrichItems(admin: Admin, cap: number) {
  const out = { picked: 0, enriched: 0, missing: 0, shorts: 0, live: 0, skipped_quota: false, api_failed: false };
  const cols = "id, external_id, rss_short, enrich_attempts";

  const fresh = await admin.from("items").select(cols)
    .is("enriched_at", null).lt("enrich_attempts", MAX_ATTEMPTS)
    .order("first_seen_at", { ascending: true }).limit(BATCH);
  if (fresh.error) throw new Error(`items select: ${fresh.error.message}`);
  const items = (fresh.data ?? []) as ItemRow[];

  if (items.length < BATCH) {
    // Live and upcoming videos change state, so look at them again every two hours.
    const live = await admin.from("items").select(cols)
      .eq("is_live", true).lt("enriched_at", new Date(Date.now() - 2 * HOUR_MS).toISOString())
      .order("enriched_at", { ascending: true }).limit(BATCH - items.length);
    if (live.error) throw new Error(`items select (live): ${live.error.message}`);
    items.push(...((live.data ?? []) as ItemRow[]));
  }
  if (items.length < BATCH) {
    // YouTube asks that stored details are refreshed within 30 days. Videos stay for up to 90, so the oldest details are read again.
    const old = await admin.from("items").select(cols)
      .lt("enriched_at", new Date(Date.now() - 25 * 24 * HOUR_MS).toISOString())
      .order("enriched_at", { ascending: true }).limit(BATCH - items.length);
    if (old.error) throw new Error(`items select (old): ${old.error.message}`);
    const have = new Set(items.map((i) => i.id));
    items.push(...((old.data ?? []) as ItemRow[]).filter((i) => !have.has(i.id)));
  }
  out.picked = items.length;
  if (items.length === 0) return out;

  if (!(await reserveQuota(admin, "general", 1, cap))) {
    out.skipped_quota = true;
    return out;
  }

  // deno-lint-ignore no-explicit-any
  let resources: any[];
  try {
    const body = await ytGet("videos", {
      part: "contentDetails,snippet,status,player",
      id: items.map((i) => i.external_id).join(","),
      maxResults: BATCH,
      // Without these the API leaves out player.embedWidth / embedHeight.
      maxWidth: EMBED_BOX,
      maxHeight: EMBED_BOX,
    }, Deno.env.get("YOUTUBE_API_KEY"));
    resources = body.items ?? [];
  } catch (e) {
    out.api_failed = true;
    const byAttempts = new Map<number, string[]>();
    for (const i of items) byAttempts.set(i.enrich_attempts, [...(byAttempts.get(i.enrich_attempts) ?? []), i.id]);
    for (const [attempts, ids] of byAttempts) {
      await admin.from("items").update({ enrich_attempts: attempts + 1 }).in("id", ids);
    }
    throw new Error(`videos.list failed: ${describeError(e)}`);
  }

  const byId = new Map<string, unknown>();
  for (const r of resources) if (typeof r?.id === "string") byId.set(r.id, r);
  const enriched_at = new Date().toISOString();

  const errors = await runUpdates(items.map((item) => () => {
    const resource = byId.get(item.external_id);
    if (!resource) {
      // Deleted or private.
      out.missing++;
      return admin.from("items")
        .update({ embeddable: false, is_live: false, is_short: item.rss_short, enriched_at })
        .eq("id", item.id);
    }
    const facts = videoFacts(resource, item.rss_short);
    out.enriched++;
    if (facts.is_short) out.shorts++;
    if (facts.is_live) out.live++;
    return admin.from("items").update({ ...facts, enriched_at }).eq("id", item.id);
  }));
  if (errors.length) throw new Error(`items update: ${errors.length} failed, first: ${errors[0]}`);
  return out;
}

async function refreshSources(admin: Admin, cap: number) {
  const out = { picked: 0, refreshed: 0, missing: 0, skipped_quota: false };
  const nowMs = Date.now();
  const stale = new Date(nowMs - 25 * DAY_MS).toISOString();
  const { data, error } = await admin.from("sources")
    .select("id, external_id, thumbnail_url, refreshed_at, created_at")
    .or(`thumbnail_url.is.null,refreshed_at.lt.${stale}`)
    .order("refreshed_at", { ascending: true }).limit(200);
  if (error) throw new Error(`sources select: ${error.message}`);

  // A channel YouTube no longer returns keeps a null thumbnail. Ask about it
  // once a day at most instead of on every run.
  const picked = ((data ?? []) as SourceRow[]).filter((s) => {
    const refreshed = Date.parse(s.refreshed_at);
    if (refreshed < nowMs - 25 * DAY_MS) return true;
    const askedBefore = refreshed - Date.parse(s.created_at) > 1_000;
    return !(askedBefore && nowMs - refreshed < DAY_MS);
  }).slice(0, BATCH);
  out.picked = picked.length;
  if (picked.length === 0) return out;

  if (!(await reserveQuota(admin, "general", 1, cap))) {
    out.skipped_quota = true;
    return out;
  }
  const body = await ytGet("channels", {
    part: "snippet,contentDetails,topicDetails",
    id: picked.map((s) => s.external_id).join(","),
    maxResults: BATCH,
  }, Deno.env.get("YOUTUBE_API_KEY"));

  const byId = new Map<string, ReturnType<typeof channelFacts>>();
  for (const r of body.items ?? []) {
    const facts = channelFacts(r);
    if (facts) byId.set(facts.external_id, facts);
  }
  const refreshed_at = new Date().toISOString();
  const errors = await runUpdates(picked.map((s) => () => {
    const facts = byId.get(s.external_id);
    if (!facts) {
      out.missing++;
      return admin.from("sources").update({ refreshed_at }).eq("id", s.id);
    }
    out.refreshed++;
    return admin.from("sources").update({
      title: facts.title,
      handle: facts.handle,
      thumbnail_url: facts.thumbnail_url,
      uploads_playlist_id: facts.uploads_playlist_id,
      // The topics give a channel its automatic kind (learning or entertainment). A channel without any gets an empty list.
      topics: facts.topics ?? [],
      refreshed_at,
    }).eq("id", s.id);
  }));
  if (errors.length) throw new Error(`sources update: ${errors.length} failed, first: ${errors[0]}`);
  return out;
}

Deno.serve(async (req) => {
  const rejected = rejectUnlessCron(req);
  if (rejected) return rejected;

  const started = Date.now();
  let admin: Admin;
  try {
    admin = adminClient();
  } catch (e) {
    return json({ ok: false, error: describeError(e) }, 500);
  }
  const jobId = await startJob(admin, JOB);
  const detail: Record<string, unknown> = {};
  const errors: string[] = [];

  let cap = 8000;
  try {
    cap = capFrom(await getConfig(admin, ["general_daily_cap"]), "general_daily_cap", 1500);
  } catch (e) {
    errors.push(describeError(e));
  }
  try {
    detail.items = await enrichItems(admin, cap);
  } catch (e) {
    errors.push(`items: ${describeError(e)}`);
  }
  try {
    detail.sources = await refreshSources(admin, cap);
  } catch (e) {
    errors.push(`sources: ${describeError(e)}`);
  }

  const ok = errors.length === 0;
  const full = { ...detail, errors, ms: Date.now() - started };
  await finishJob(admin, jobId, JOB, ok, full);
  return json({ ok, ...full });
});
