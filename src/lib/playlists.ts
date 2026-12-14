import { BUILT_IN_PLAYLISTS, sortPlaylists } from "@/core/playlists";
import type { Db } from "./supabase/server";

export interface PlaylistSummary {
  id: string;
  name: string;
  kind: string;
  count: number;
  /** When a copy of a YouTube playlist was last read from YouTube. Null for lists made in the app. */
  importedAt: string | null;
}

/**
 * A person's playlists with the number of videos in each. "Watch later" and
 * "Liked videos" are created the first time this runs for an account.
 */
export async function myPlaylists(supabase: Db, userId: string): Promise<PlaylistSummary[]> {
  const { data } = await supabase.from("playlists").select("id, name, kind, imported_at, playlist_items(count)").eq("user_id", userId);
  const lists: PlaylistSummary[] = (data ?? []).map((p) => ({ id: p.id, name: p.name, kind: p.kind, count: p.playlist_items?.[0]?.count ?? 0, importedAt: p.imported_at }));
  // The new rows are taken from the answer of the insert. Reading the list a second time inside one page
  // render would return the first answer again, because identical requests are answered once per render.
  for (const b of BUILT_IN_PLAYLISTS.filter((b) => !lists.some((p) => p.kind === b.kind))) {
    // Two tabs opening at once may both try this. The second insert is refused by the database and that is fine.
    const { data: made } = await supabase.from("playlists").insert({ user_id: userId, name: b.name, kind: b.kind }).select("id, name, kind").single();
    if (made) lists.push({ ...made, count: 0, importedAt: null });
  }
  return sortPlaylists(lists);
}
