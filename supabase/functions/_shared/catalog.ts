// Writing shared sources and items. Nothing runs at import time.
import type { Admin } from "./admin.ts";
import type { ChannelFacts } from "./video.ts";

export interface NewItem {
  source_id: string;
  external_id: string;
  title: string;
  thumbnail_url: string | null;
  published_at: string;
  rss_short: boolean;
}

/**
 * Insert videos that are not known yet. Existing rows are left exactly as they
 * are, so `first_seen_at` never moves. Returns how many rows were new.
 */
export async function insertItems(admin: Admin, rows: NewItem[]): Promise<number> {
  if (rows.length === 0) return 0;
  const { data, error } = await admin
    .from("items")
    .upsert(rows, { onConflict: "external_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(`items insert: ${error.message}`);
  return data?.length ?? 0;
}

/** Item ids for a list of video ids. */
export async function itemIdsFor(admin: Admin, videoIds: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (videoIds.length === 0) return map;
  const { data, error } = await admin.from("items").select("id, external_id").in("external_id", videoIds);
  if (error) throw new Error(`items lookup: ${error.message}`);
  for (const r of data ?? []) map.set(r.external_id, r.id);
  return map;
}

/**
 * Make sure a source exists for each channel, knowing only id and title.
 * Rows that already exist are not touched. Returns channel id -> source id.
 */
export async function ensureSources(
  admin: Admin,
  channels: { external_id: string; title: string }[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Map(channels.map((c) => [c.external_id, c])).values()];
  if (unique.length === 0) return map;
  const { error } = await admin
    .from("sources")
    .upsert(
      unique.map((c) => ({ kind: "youtube_channel", external_id: c.external_id, title: c.title || c.external_id })),
      { onConflict: "kind,external_id", ignoreDuplicates: true },
    );
  if (error) throw new Error(`sources insert: ${error.message}`);
  const { data, error: e2 } = await admin
    .from("sources")
    .select("id, external_id")
    .eq("kind", "youtube_channel")
    .in("external_id", unique.map((c) => c.external_id));
  if (e2) throw new Error(`sources lookup: ${e2.message}`);
  for (const r of data ?? []) map.set(r.external_id, r.id);
  return map;
}

/**
 * Store fresh channel details from channels.list. New rows are created; on
 * existing rows only the descriptive columns change (never the fetch schedule),
 * unless `extra` asks for more. Returns channel id -> source id.
 */
export async function upsertChannels(
  admin: Admin,
  channels: ChannelFacts[],
  extra: Record<string, unknown> = {},
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (channels.length === 0) return map;
  const refreshed_at = new Date().toISOString();
  const { data, error } = await admin
    .from("sources")
    .upsert(
      // Topics are left out here: the daily refresh reads them, and an answer without them must not wipe stored ones.
      channels.map(({ topics: _topics, ...c }) => ({ kind: "youtube_channel", ...c, refreshed_at, ...extra })),
      { onConflict: "kind,external_id" },
    )
    .select("id, external_id");
  if (error) throw new Error(`sources upsert: ${error.message}`);
  for (const r of data ?? []) map.set(r.external_id, r.id);
  return map;
}
