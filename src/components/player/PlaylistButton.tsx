import type { PlaylistVideo } from "@/core/playlists";
import { myPlaylists } from "@/lib/playlists";
import { createClient } from "@/lib/supabase/server";
import { AddToPlaylist } from "./AddToPlaylist";

/** Loads the reader's playlists and which of them hold this video, then shows the "Add to playlist" panel. */
export async function PlaylistButton({ userId, video }: { userId: string; video: PlaylistVideo }) {
  const supabase = await createClient();
  const [lists, { data: held }] = await Promise.all([
    myPlaylists(supabase, userId),
    supabase.from("playlist_items").select("playlist_id").eq("user_id", userId).eq("video_id", video.id),
  ]);
  const has = new Set((held ?? []).map((h) => h.playlist_id));
  return <AddToPlaylist key={video.id} video={video} lists={lists.filter((l) => l.kind !== "youtube").map((l) => ({ id: l.id, name: l.name, has: has.has(l.id) }))} />;
}
