import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TimeUp } from "@/components/app/TimeUp";
import { UsageTracker } from "@/components/app/UsageTracker";
import { PlaylistButton } from "@/components/player/PlaylistButton";
import { WatchView } from "@/components/player/WatchView";
import { PageShell } from "@/components/ui";
import { isPlaylistId, isVideoId } from "@/core/playlists";
import { channelPageHref } from "@/core/search";
import type { Chapter } from "@/core/types";
import { getBudget } from "@/lib/digest";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Watch" };

/** A video opened from a playlist. Its details were stored when it was saved, so YouTube is not asked again. */
export default async function PlaylistWatchPage({ params }: { params: Promise<{ id: string; videoId: string }> }) {
  const { id, videoId } = await params;
  if (!isPlaylistId(id) || !isVideoId(videoId)) notFound();
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const { data: item } = await supabase
    .from("playlist_items")
    .select("video_id, title, channel_title, channel_id, published_at, duration_seconds, description, chapters")
    .eq("user_id", profile.user_id)
    .eq("playlist_id", id)
    .eq("video_id", videoId)
    .maybeSingle();
  if (!item) notFound();

  const now = new Date();
  const budget = await getBudget(supabase, profile, now);
  if (budget.exhausted) {
    return (
      <PageShell>
        <TimeUp limitSeconds={budget.limitSeconds} />
      </PageShell>
    );
  }
  const chapters = item.chapters as unknown as Chapter[] | null;

  return (
    <PageShell width="lg">
      <UsageTracker limited={budget.limited} />
      <WatchView
        videoId={item.video_id}
        title={item.title}
        sourceTitle={item.channel_title}
        channelHref={channelPageHref(item.channel_id, `/playlists/${id}/${item.video_id}`)}
        publishedAt={item.published_at ?? undefined}
        durationSeconds={item.duration_seconds}
        backHref={`/playlists/${id}`}
        backLabel="Back to the playlist"
        now={now}
        chapters={chapters}
        description={item.description}
        extra={
          <PlaylistButton
            userId={profile.user_id}
            video={{ id: item.video_id, title: item.title, channel: item.channel_title, channelId: item.channel_id, publishedAt: item.published_at, duration: item.duration_seconds, description: item.description, chapters }}
          />
        }
      />
    </PageShell>
  );
}
