import type { FeedCardItem } from "@/adapters/types";
import { getStoredPage, type PageInfo } from "@/core/paging";
import { treatAsShort } from "@/core/shorts";
import type { Chapter } from "@/core/types";
import type { Db } from "./supabase/server";

export interface FeedRow {
  id: string;
  local_date: string;
  slot_time: string;
  page_size: number;
  /** Videos on the numbered pages. */
  item_count: number;
  page_count: number;
  /** Suggestions kept in their own list, outside the pages. */
  extra_count: number;
  created_at: string;
}

export const FEED_COLUMNS = "id, local_date, slot_time, page_size, item_count, page_count, extra_count, created_at";

/** A digest the signed-in person owns, or null. Row level security does the ownership check. */
export async function getFeed(db: Db, feedId: string): Promise<FeedRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(feedId)) return null;
  const { data } = await db.from("feeds").select(FEED_COLUMNS).eq("id", feedId).maybeSingle();
  return data;
}

const ITEM_SELECT =
  "position, page, reason, opened_at, items(external_id, title, published_at, duration_seconds, is_short, rss_short, chapters, sources(title, external_id))";
const ITEM_SELECT_FULL =
  "position, page, reason, opened_at, items(external_id, title, description, published_at, duration_seconds, is_short, rss_short, chapters, sources(title, external_id))";

function readChapters(raw: unknown): Chapter[] | null {
  if (!Array.isArray(raw)) return null;
  const list = raw.filter((c): c is Chapter => typeof c?.t === "number" && typeof c?.title === "string");
  return list.length > 0 ? list : null;
}

function toCard(feedId: string, row: {
  position: number;
  page: number;
  reason: string;
  opened_at: string | null;
  items: { external_id: string; title: string; description?: string | null; published_at: string; duration_seconds: number | null; is_short: boolean | null; rss_short: boolean; chapters?: unknown; sources: { title: string; external_id: string } | null } | null;
}): FeedCardItem | null {
  if (!row.items) return null;
  return {
    position: row.position,
    page: row.page,
    kind: "youtube_video",
    externalId: row.items.external_id,
    title: row.items.title,
    sourceTitle: row.items.sources?.title ?? "",
    channelId: row.items.sources?.external_id ?? null,
    publishedAt: row.items.published_at,
    durationSeconds: row.items.duration_seconds,
    isShort: treatAsShort({ isShort: row.items.is_short, rssShort: row.items.rss_short }),
    reason: row.reason,
    opened: row.opened_at != null,
    href: `/f/${feedId}/${row.position}`,
    chapters: readChapters(row.items.chapters),
    description: row.items.description ?? null,
  };
}

/** One page of a stored digest. Which video is on which page was frozen when the digest was made. */
export async function getFeedPage(db: Db, feed: FeedRow, requestedPage: number): Promise<{ page: PageInfo; items: FeedCardItem[] }> {
  const page = getStoredPage(feed.page_count, requestedPage);
  const { data } = await db.from("feed_items").select(ITEM_SELECT).eq("feed_id", feed.id).eq("page", page.page).order("position");
  const items = (data ?? []).map((r) => toCard(feed.id, r)).filter((c): c is FeedCardItem => c !== null);
  return { page, items };
}

/** The suggestions of a digest that keeps them in their own list. */
export async function getFeedExtras(db: Db, feed: FeedRow): Promise<FeedCardItem[]> {
  if (feed.extra_count === 0) return [];
  const { data } = await db.from("feed_items").select(ITEM_SELECT).eq("feed_id", feed.id).eq("page", 0).order("position");
  return (data ?? []).map((r) => toCard(feed.id, r)).filter((c): c is FeedCardItem => c !== null);
}

export async function getFeedItem(db: Db, feed: FeedRow, position: number): Promise<FeedCardItem | null> {
  if (!Number.isInteger(position) || position < 0 || position >= feed.item_count + feed.extra_count) return null;
  const { data } = await db.from("feed_items").select(ITEM_SELECT_FULL).eq("feed_id", feed.id).eq("position", position).maybeSingle();
  return data ? toCard(feed.id, data) : null;
}

/** Where a video's Back button leads: its page of the digest, or the list of suggestions. */
export function feedPageHref(feedId: string, page: number): string {
  return page === 0 ? `/f/${feedId}?p=suggested` : `/f/${feedId}?p=${page}`;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Saturday 18:00" from a digest's local date and time. */
export function feedLabel(feed: { local_date: string; slot_time: string }, todayLocalDate: string): string {
  const time = feed.slot_time.slice(0, 5);
  if (feed.local_date === todayLocalDate) return `Today ${time}`;
  const [y, m, d] = feed.local_date.split("-").map(Number);
  const day = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${day} ${time}`;
}

/** "today at 18:00", "tomorrow at 07:00" or "on Monday at 07:00", in the reader's timezone. */
export function describeWhen(when: Date, now: Date, tz: string): string {
  const fmtDate = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(when);
  const a = fmtDate.format(now);
  const b = fmtDate.format(when);
  if (a === b) return `today at ${time}`;
  if (fmtDate.format(new Date(now.getTime() + 24 * 3600_000)) === b) return `tomorrow at ${time}`;
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long" }).format(when);
  return `on ${weekday} at ${time}`;
}
