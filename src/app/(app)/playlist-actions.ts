"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cleanPlaylistName, cleanPlaylistVideo, isPlaylistId, isVideoId } from "@/core/playlists";
import { allow } from "@/lib/rate-limit";
import { createAdminClient, createClient, requireUser } from "@/lib/supabase/server";

export type PlaylistResult = { ok: true; id?: string; name?: string } | { ok: false; error: string };

const SAVE_FAILED = "That could not be saved. Please try again.";
const SLOW_DOWN = "That was a lot of changes in a short time. Please wait a few minutes.";

/** The database states its own limits in plain words (code P0001) and refuses a second playlist of the same name (23505). */
function reason(error: { code?: string; message?: string } | null): string {
  if (error?.code === "P0001" && error.message) return error.message;
  if (error?.code === "23505") return "You already have a playlist with that name.";
  return SAVE_FAILED;
}

async function gate(userId: string): Promise<boolean> {
  return allow(createAdminClient(), `playlists:${userId}`, 600, 150);
}

/** Puts a video into a playlist, or takes it out. Called by the "Add to playlist" panel under the player. */
export async function setInPlaylist(playlistId: string, rawVideo: unknown, on: boolean): Promise<PlaylistResult> {
  const user = await requireUser();
  const video = cleanPlaylistVideo(rawVideo);
  if (!isPlaylistId(playlistId) || !video) return { ok: false, error: SAVE_FAILED };
  if (!(await gate(user.id))) return { ok: false, error: SLOW_DOWN };
  const supabase = await createClient();
  if (!on) {
    const { error } = await supabase.from("playlist_items").delete().eq("user_id", user.id).eq("playlist_id", playlistId).eq("video_id", video.id);
    if (error) return { ok: false, error: SAVE_FAILED };
  } else {
    const { error } = await supabase.from("playlist_items").upsert(
      {
        playlist_id: playlistId,
        user_id: user.id,
        video_id: video.id,
        title: video.title,
        channel_title: video.channel,
        channel_id: video.channelId ?? null,
        published_at: video.publishedAt,
        duration_seconds: video.duration,
        description: video.description,
        chapters: video.chapters ? JSON.parse(JSON.stringify(video.chapters)) : null,
      },
      { onConflict: "playlist_id,video_id", ignoreDuplicates: true },
    );
    if (error) return { ok: false, error: reason(error) };
  }
  revalidatePath("/playlists", "layout");
  return { ok: true, id: playlistId };
}

/** Creates a playlist and puts the video in it, in one press. */
export async function createPlaylistWithVideo(rawName: unknown, rawVideo: unknown): Promise<PlaylistResult> {
  const user = await requireUser();
  const name = cleanPlaylistName(rawName);
  if (!name) return { ok: false, error: "Give the playlist a name." };
  if (!(await gate(user.id))) return { ok: false, error: SLOW_DOWN };
  const supabase = await createClient();
  const { data, error } = await supabase.from("playlists").insert({ user_id: user.id, name }).select("id, name").single();
  if (error || !data) return { ok: false, error: reason(error) };
  const added = await setInPlaylist(data.id, rawVideo, true);
  if (!added.ok) return added;
  return { ok: true, id: data.id, name: data.name };
}

/** "Create playlist" on the Playlists page. */
export async function createPlaylist(formData: FormData) {
  const user = await requireUser();
  const name = cleanPlaylistName(formData.get("name"));
  if (!name) redirect("/playlists?err=name");
  if (!(await gate(user.id))) redirect("/playlists?err=slow_down");
  const supabase = await createClient();
  const { data, error } = await supabase.from("playlists").insert({ user_id: user.id, name }).select("id").single();
  if (error || !data) redirect(`/playlists?err=${error?.code === "23505" ? "taken" : error?.code === "P0001" ? "limit" : "save"}`);
  revalidatePath("/playlists", "layout");
  redirect(`/playlists/${data.id}?ok=created`);
}

/** Renames a playlist the reader made. The two ready-made lists keep their names. */
export async function renamePlaylist(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!isPlaylistId(id)) redirect("/playlists");
  const name = cleanPlaylistName(formData.get("name"));
  if (!name) redirect(`/playlists/${id}?err=name`);
  const supabase = await createClient();
  const { error } = await supabase.from("playlists").update({ name }).eq("user_id", user.id).eq("id", id).eq("kind", "custom");
  if (error) redirect(`/playlists/${id}?err=${error.code === "23505" ? "taken" : "save"}`);
  revalidatePath("/playlists", "layout");
  redirect(`/playlists/${id}?ok=renamed`);
}

/** Deletes a playlist the reader made, or the app's copy of a YouTube playlist. Nothing on YouTube changes. */
export async function deletePlaylist(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!isPlaylistId(id)) redirect("/playlists");
  const supabase = await createClient();
  const { error } = await supabase.from("playlists").delete().eq("user_id", user.id).eq("id", id).in("kind", ["custom", "youtube"]);
  if (error) redirect(`/playlists/${id}?err=save`);
  revalidatePath("/playlists", "layout");
  redirect("/playlists?ok=deleted");
}

/** "Remove" next to a video on a playlist page. */
export async function removeFromPlaylist(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const videoId = String(formData.get("video_id") ?? "");
  if (!isPlaylistId(id)) redirect("/playlists");
  if (!isVideoId(videoId)) redirect(`/playlists/${id}`);
  const supabase = await createClient();
  const { error } = await supabase.from("playlist_items").delete().eq("user_id", user.id).eq("playlist_id", id).eq("video_id", videoId);
  revalidatePath("/playlists", "layout");
  redirect(`/playlists/${id}?${error ? "err=save" : "ok=removed"}`);
}
