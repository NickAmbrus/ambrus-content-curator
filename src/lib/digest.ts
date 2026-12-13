import { buildFeed } from "@/core/feed";
import { budgetState, type BudgetState } from "@/core/budget";
import { resolveRule } from "@/core/modes";
import { localDateString } from "@/core/schedule";
import type { Candidate, FeedEntry, Reason } from "@/core/types";
import type { Db, Profile } from "./supabase/server";

const DAY = 24 * 60 * 60 * 1000;

/**
 * How far back a digest looks for videos from followed channels: back to the
 * previous digest, at least 4 days and at most 14. The first digest looks back a week.
 */
export function lookbackStart(lastFeedAt: Date | null, now: Date): Date {
  if (!lastFeedAt) return new Date(now.getTime() - 7 * DAY);
  const earliest = now.getTime() - 14 * DAY;
  const latest = now.getTime() - 4 * DAY;
  return new Date(Math.max(earliest, Math.min(latest, lastFeedAt.getTime())));
}

export interface DigestResult {
  /** Null when there was nothing new, or when this slot already has a digest. */
  feedId: string | null;
  entries: FeedEntry[];
  alreadyExisted: boolean;
}

/** Assemble and store one digest for one person. Uses the secret-key client. */
export async function createDigest(
  admin: Db,
  profile: Profile,
  slot: { localDate: string; slotTime: string; scheduleId: string | null },
  now: Date,
): Promise<DigestResult> {
  const userId = profile.user_id;
  const { data: last } = await admin
    .from("feeds")
    .select("created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const since = lookbackStart(last ? new Date(last.created_at) : null, now);

  const { data: rows, error } = await admin.rpc("digest_candidates", { p_user: userId, p_since: since.toISOString() });
  if (error) throw new Error(`digest_candidates failed: ${error.message}`);

  const candidates: Candidate[] = (rows ?? []).map((r) => ({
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
  }));

  const entries = buildFeed(candidates, {
    hideShorts: profile.hide_shorts,
    maxItems: profile.max_items,
    followedPerPage: profile.page_size,
    suggestedPerPage: profile.suggest_per_page,
    separateSuggestions: profile.suggest_separate,
    trending: profile.trending,
    rule: resolveRule(profile.feed_mode, profile.custom_modes),
  });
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
