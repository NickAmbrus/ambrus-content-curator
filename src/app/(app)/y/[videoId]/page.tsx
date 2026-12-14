import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TimeUp } from "@/components/app/TimeUp";
import { UsageTracker } from "@/components/app/UsageTracker";
import { PlaylistButton } from "@/components/player/PlaylistButton";
import { WatchView } from "@/components/player/WatchView";
import { PageShell } from "@/components/ui";
import { type ChannelView, isChannelId, normalizeQuery, type SearchResult } from "@/core/search";
import { getBudget } from "@/lib/digest";
import { createAdminClient, createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Watch" };

/** A video opened from a YouTube search. Its details come from the stored answer of that search. */
export default async function YoutubeWatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ videoId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { videoId } = await params;
  const sp = await searchParams;
  const typed = (typeof sp.q === "string" ? sp.q : "").replace(/\s+/g, " ").trim().slice(0, 80);
  const p = Number.parseInt(typeof sp.p === "string" ? sp.p : "1", 10);
  const channelId = isChannelId(sp.c) ? sp.c : null;
  const searchHref = typed ? `/search?q=${encodeURIComponent(typed)}${p > 1 ? `&p=${p}` : ""}` : "/search";
  const back = channelId ? `/c/${channelId}${typed ? `?q=${encodeURIComponent(typed)}` : ""}` : searchHref;
  const { profile } = await requireOnboarded();
  const q = normalizeQuery(typed);
  if (!/^[\w-]{11}$/.test(videoId) || (!channelId && !q)) redirect("/search");

  // The video's details come from the stored answer it was opened from: a channel page or a search.
  // Stored answers are gone after a week. The page it came from fetches them again.
  let video: SearchResult | undefined;
  if (channelId) {
    const { data: stored } = await createAdminClient().from("channel_cache").select("data").eq("channel_id", channelId).maybeSingle();
    video = ((stored?.data as unknown as ChannelView | null)?.videos ?? []).find((r) => r.id === videoId);
  } else {
    const { data: stored } = await createAdminClient().from("search_cache").select("results").eq("query", q).maybeSingle();
    video = ((stored?.results ?? []) as unknown as SearchResult[]).find((r) => r.id === videoId);
  }
  if (!video) redirect(back);

  const supabase = await createClient();
  const now = new Date();
  const budget = await getBudget(supabase, profile, now);
  if (budget.exhausted) {
    return (
      <PageShell>
        <TimeUp limitSeconds={budget.limitSeconds} />
      </PageShell>
    );
  }

  return (
    <PageShell width="lg">
      <UsageTracker limited={budget.limited} />
      <WatchView
        videoId={video.id}
        title={video.title}
        sourceTitle={video.channel}
        publishedAt={video.publishedAt}
        durationSeconds={video.duration}
        backHref={back}
        backLabel={channelId ? "Back to the channel" : "Back to the search"}
        now={now}
        chapters={video.chapters}
        description={video.description}
        extra={
          <PlaylistButton
            userId={profile.user_id}
            video={{ id: video.id, title: video.title, channel: video.channel, publishedAt: video.publishedAt, duration: video.duration, description: video.description, chapters: video.chapters }}
          />
        }
      />
    </PageShell>
  );
}
