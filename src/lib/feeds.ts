import type { FeedCardItem } from "@/adapters/types";
import { getPage, type PageInfo } from "@/core/paging";
import { treatAsShort } from "@/core/shorts";
import type { Chapter } from "@/core/types";
import type { Db } from "./supabase/server";

export interface FeedRow {
  id: string;
  local_date: string;
  slot_time: string;
  page_size: number;
  item_count: number;
  created_at: string;
}

/** A digest the signed-in person owns, or null. Row level security does the ownership check. */
export async function getFeed(db: Db, feedId: string): Promise<FeedRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(feedId)) return null;
  const { data } = await db.from("feeds").select("id, local_date, slot_time, page_size, item_count, created_at").eq("id", feedId).maybeSingle();
  return data;
}

const ITEM_SELECT =
  "position, reason, opened_at, items(external_id, title, published_at, duration_seconds, is_short, rss_short, chapters, sources(title))";

function readChapters(raw: unknown): Chapter[] | null {
  if (!Array.isArray(raw)) return null;
  const list = raw.filter((c): c is Chapter => typeof c?.t === "number" && typeof c?.title === "string");
  return list.length > 0 ? list : null;
}

function toCard(feedId: string, row: {
  position: number;
  reason: string;
  opened_at: string | null;
  items: { external_id: string; title: string; published_at: string; duration_seconds: number | null; is_short: boolean | null; rss_short: boolean; chapters?: unknown; sources: { title: string } | null } | null;
}): FeedCardItem | null {
  if (!row.items) return null;
  return {
    position: row.position,
    kind: "youtube_video",
    externalId: row.items.external_id,
    title: row.items.title,
    sourceTitle: row.items.sources?.title ?? "",
    publishedAt: row.items.published_at,
    durationSeconds: row.items.duration_seconds,
    isShort: treatAsShort({ isShort: row.items.is_short, rssShort: row.items.rss_short }),
    reason: row.reason,
    opened: row.opened_at != null,
    href: `/f/${feedId}/${row.position}`,
    chapters: readChapters(row.items.chapters),
  };
}

/** One page of a stored digest. The list and the page size were frozen when the digest was made. */
export async function getFeedPage(db: Db, feed: FeedRow, requestedPage: number): Promise<{ page: PageInfo; items: FeedCardItem[] }> {
  const page = getPage(feed.item_count, feed.page_size, requestedPage);
  const { data } = await db
    .from("feed_items")
    .select(ITEM_SELECT)
    .eq("feed_id", feed.id)
    .gte("position", page.start)
    .lt("position", page.end)
    .order("position");
  const items = (data ?? []).map((r) => toCard(feed.id, r)).filter((c): c is FeedCardItem => c !== null);
  return { page, items };
}

export async function getFeedItem(db: Db, feed: FeedRow, position: number): Promise<FeedCardItem | null> {
  if (!Number.isInteger(position) || position < 0 || position >= feed.item_count) return null;
  const { data } = await db.from("feed_items").select(ITEM_SELECT).eq("feed_id", feed.id).eq("position", position).maybeSingle();
  return data ? toCard(feed.id, data) : null;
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
