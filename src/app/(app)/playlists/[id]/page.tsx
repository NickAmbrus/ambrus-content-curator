import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { deletePlaylist, removeFromPlaylist, renamePlaylist } from "@/app/(app)/playlist-actions";
import { VideoCard } from "@/components/feed/VideoCard";
import { Field, Input, LinkButton, Notice, PageShell, PageTitle } from "@/components/ui";
import { RowSubmit, SubmitButton } from "@/components/ui/pending";
import { isPlaylistId, PLAYLIST_NAME_MAX, videosLabel } from "@/core/playlists";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Playlist" };

const OK: Record<string, string> = { created: "The playlist is created.", renamed: "Renamed.", removed: "Removed from this playlist." };
const ERR: Record<string, string> = {
  name: "Give the playlist a name.",
  taken: "You already have a playlist with that name.",
  save: "That could not be saved. Please try again.",
};

/** One playlist: its videos, newest addition first. Each opens in the app's own player. */
export default async function PlaylistPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isPlaylistId(id)) notFound();
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const { data: list } = await supabase.from("playlists").select("id, name, kind").eq("user_id", profile.user_id).eq("id", id).maybeSingle();
  if (!list) notFound();
  const copy = list.kind === "youtube";
  const { data: rows } = await supabase
    .from("playlist_items")
    .select("video_id, title, channel_title, published_at, duration_seconds, added_at")
    .eq("user_id", profile.user_id)
    .eq("playlist_id", id)
    .order("added_at", { ascending: false })
    .limit(500);
  const videos = rows ?? [];
  const now = new Date();
  const flash = typeof sp.ok === "string" ? OK[sp.ok] : typeof sp.err === "string" ? ERR[sp.err] : undefined;

  return (
    <PageShell>
      <PageTitle sub={copy ? `${videosLabel(videos.length)}. A copy of your YouTube playlist, newest addition first.` : `${videosLabel(videos.length)}, newest addition first.`}>{list.name}</PageTitle>
      {flash ? (
        <div className="mb-5" role="status">
          <Notice>{flash}</Notice>
        </div>
      ) : null}

      {videos.length > 0 ? (
        <ol className="flex flex-col gap-3">
          {videos.map((v, position) => (
            <VideoCard
              key={v.video_id}
              now={now}
              item={{
                position,
                kind: "youtube_video",
                externalId: v.video_id,
                title: v.title,
                sourceTitle: v.channel_title,
                publishedAt: v.published_at ?? v.added_at,
                durationSeconds: v.duration_seconds,
                isShort: false,
                reason: "following",
                opened: false,
                href: `/playlists/${list.id}/${v.video_id}`,
              }}
              after={
                copy ? undefined : (
                  <form action={removeFromPlaylist} className="flex justify-end">
                    <input type="hidden" name="id" value={list.id} />
                    <input type="hidden" name="video_id" value={v.video_id} />
                    <RowSubmit>Remove from this playlist</RowSubmit>
                  </form>
                )
              }
            />
          ))}
        </ol>
      ) : (
        <p className="rounded-xl border border-line bg-surface px-4 py-4 text-muted">
          {copy ? "YouTube showed no videos in this playlist." : "No videos yet. Open a video and press \"Add to playlist\" under the player."}
        </p>
      )}

      {copy ? (
        <details className="mt-6 rounded-xl border border-line">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">Remove this copy from the app</summary>
          <form action={deletePlaylist} className="border-t border-line p-4">
            <input type="hidden" name="id" value={list.id} />
            <p className="mb-2 text-sm text-muted">This removes the copy from this app. The playlist on YouTube stays as it is, and the next import brings the copy back.</p>
            <RowSubmit pendingLabel="Removing">Remove this copy</RowSubmit>
          </form>
        </details>
      ) : null}

      {list.kind === "custom" ? (
        <details className="mt-6 rounded-xl border border-line">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">Rename or delete this playlist</summary>
          <div className="flex flex-col gap-6 border-t border-line p-4">
            <form action={renamePlaylist} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={list.id} />
              <Field label="Name">
                <Input name="name" required maxLength={PLAYLIST_NAME_MAX} defaultValue={list.name} />
              </Field>
              <div>
                <SubmitButton variant="secondary">Save the name</SubmitButton>
              </div>
            </form>
            <form action={deletePlaylist}>
              <input type="hidden" name="id" value={list.id} />
              <p className="mb-2 text-sm text-muted">Deleting removes the playlist and its {videosLabel(videos.length)} from this app. It cannot be undone.</p>
              <RowSubmit pendingLabel="Deleting">Delete this playlist</RowSubmit>
            </form>
          </div>
        </details>
      ) : null}

      <nav className="mt-6" aria-label="More">
        <LinkButton href="/playlists" variant="quiet" full>
          All playlists
        </LinkButton>
      </nav>
    </PageShell>
  );
}
