import { buildFeed, type FeedOptions } from "@/core/feed";
import { budgetState, type BudgetState } from "@/core/budget";
import { resolveRule } from "@/core/modes";
import { localDateString } from "@/core/schedule";
import { channelKind, opensSince, periodDaysFrom, recentMs } from "@/core/tuning";
import type { Candidate, FeedEntry, Reason } from "@/core/types";
import type { Database } from "./supabase/database.types";
import type { Db, Profile } from "./supabase/server";

type CandidateRow = Database["public"]["Functions"]["digest_candidates"]["Returns"][number];
/** At most this many thousand videos are looked at for one digest. */
const CANDIDATE_PAGES = 5;

export interface DigestResult {
  /** Null when there was nothing new, or when this slot already has a digest. */
  feedId: string | null;
  entries: FeedEntry[];
  alreadyExisted: boolean;
}

/**
 * Everything a digest is built from: the videos that could go in and the reader's settings.
 * The preview tool (scripts/preview-digest.ts) uses the same function, so it shows what a real digest would hold.
 */
export async function gatherDigest(admin: Db, profile: Profile, now: Date): Promise<{ candidates: Candidate[]; options: FeedOptions }> {
  const userId = profile.user_id;
  const { data: schedules } = await admin.from("schedules").select("weekdays").eq("user_id", userId).eq("enabled", true);
  const periodDays = periodDaysFrom((schedules ?? []).map((s) => s.weekdays));
  // Videos uploaded before this moment count as "earlier": they go in only with "Fill up with earlier videos".
  const since = new Date(now.getTime() - recentMs(periodDays));

  // The database answers with 1,000 rows at most per request, so the list is read in parts, newest first.
  const rows: CandidateRow[] = [];
  for (let from = 0; from < CANDIDATE_PAGES * 1000; from += 1000) {
    const { data, error } = await admin
      .rpc("digest_candidates", { p_user: userId, p_since: since.toISOString() })
      .order("published_at", { ascending: false })
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`digest_candidates failed: ${error.message}`);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }

  // Opened videos per channel. Without them the order is newest first everywhere.
  const { data: openRows, error: openError } = await admin.rpc("channel_opens", { p_user: userId, p_since: opensSince(now).toISOString() });
  if (openError) console.error(`channel_opens failed: ${openError.message}`);
  const opens = new Map((openRows ?? []).map((r) => [r.source_id, r.opens]));

  const candidates: Candidate[] = rows.map((r) => ({
    id: r.id,
    sourceId: r.source_id,
    publishedAt: r.published_at,
    durationSeconds: r.duration_seconds,
    isShort: r.is_short,
    rssShort: r.rss_short,
    isLive: r.is_live,
    embeddable: r.embeddable,
    categoryId: r.category_id,
    title: r.title,
    reason: r.reason as Reason,
    seen: r.seen as Candidate["seen"],
    channelKind: channelKind({ chosen: r.follow_kind, topics: r.source_topics, mainCategory: r.main_category }),
    channelOpens: opens.get(r.source_id) ?? 0,
  }));
  return {
    candidates,
    options: {
      hideShorts: profile.hide_shorts,
      maxItems: profile.max_items,
      followedPerPage: profile.page_size,
      suggestedPerPage: profile.suggest_per_page,
      separateSuggestions: profile.suggest_separate,
      trending: profile.trending,
      rule: resolveRule(profile.feed_mode, profile.custom_modes),
      now,
      periodDays,
    },
  };
}

/** Assemble and store one digest for one person. Uses the secret-key client. */
export async function createDigest(
  admin: Db,
  profile: Profile,
  slot: { localDate: string; slotTime: string; scheduleId: string | null },
  now: Date,
): Promise<DigestResult> {
  const userId = profile.user_id;
  const { candidates, options } = await gatherDigest(admin, profile, now);
  const entries = buildFeed(candidates, options);
  if (entries.length === 0) return { feedId: null, entries, alreadyExisted: false };

  const { data: feedId, error: createError } = await admin.rpc("create_feed", {
    p_user: userId,
    p_schedule: slot.scheduleId as string,
    p_local_date: slot.localDate,
    p_slot_time: slot.slotTime,
    p_page_size: profile.page_size + (profile.suggest_separate ? 0 : profile.suggest_per_page),
    p_entries: entries as unknown as never,
  });
  if (createError) throw new Error(`create_feed failed: ${createError.message}`);
  return { feedId: feedId ?? null, entries, alreadyExisted: !feedId };
}

/** Today's reading time against the person's own limit. */
export async function getBudget(db: Db, profile: Profile, now: Date = new Date()): Promise<BudgetState> {
  if (profile.daily_minutes == null) return budgetState(null, 0);
  const { data } = await db
    .from("usage_days")
    .select("seconds")
    .eq("user_id", profile.user_id)
    .eq("local_date", localDateString(now, profile.timezone))
    .maybeSingle();
  return budgetState(profile.daily_minutes, data?.seconds ?? 0);
}
