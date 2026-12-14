import { BUILT_IN_PLAYLISTS, sortPlaylists } from "@/core/playlists";
import type { Db } from "./supabase/server";

export interface PlaylistSummary {
  id: string;
  name: string;
  kind: string;
  count: number;
}

/**
 * A person's playlists with the number of videos in each. "Watch later" and
 * "Liked videos" are created the first time this runs for an account.
 */
export async function myPlaylists(supabase: Db, userId: string): Promise<PlaylistSummary[]> {
  const read = () => supabase.from("playlists").select("id, name, kind, playlist_items(count)").eq("user_id", userId);
  let { data } = await read();
  const missing = BUILT_IN_PLAYLISTS.filter((b) => !(data ?? []).some((p) => p.kind === b.kind));
  if (missing.length > 0) {
    // Two tabs opening at once may both try this. The second insert is refused by the database and that is fine.
    for (const b of missing) await supabase.from("playlists").insert({ user_id: userId, name: b.name, kind: b.kind });
    ({ data } = await read());
  }
  return sortPlaylists((data ?? []).map((p) => ({ id: p.id, name: p.name, kind: p.kind, count: p.playlist_items?.[0]?.count ?? 0 })));
}
