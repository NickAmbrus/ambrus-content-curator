import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TimeUp } from "@/components/app/TimeUp";
import { UsageTracker } from "@/components/app/UsageTracker";
import { PlaylistButton } from "@/components/player/PlaylistButton";
import { WatchView } from "@/components/player/WatchView";
import { PageShell } from "@/components/ui";
import { channelPageHref } from "@/core/search";
import { getBudget } from "@/lib/digest";
import { feedPageHref, getFeed, getFeedItem } from "@/lib/feeds";
import { reasonLabel } from "@/lib/format";
import { createAdminClient, createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Watch" };

export default async function WatchPage({ params }: { params: Promise<{ feedId: string; position: string }> }) {
  const { feedId, position: rawPosition } = await params;
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const feed = await getFeed(supabase, feedId);
  if (!feed || !/^\d{1,3}$/.test(rawPosition)) notFound();
  const position = Number(rawPosition);
  const item = await getFeedItem(supabase, feed, position);
  if (!item) notFound();

  const backHref = feedPageHref(feed.id, item.page ?? 1);
  const now = new Date();
  const budget = await getBudget(supabase, profile, now);
  if (budget.exhausted) {
    return (
      <PageShell>
        <TimeUp limitSeconds={budget.limitSeconds} />
      </PageShell>
    );
  }

  if (!item.opened) {
    // Ownership was established above through row level security; only the server may write digests.
    await createAdminClient()
      .from("feed_items")
      .update({ opened_at: now.toISOString() })
      .eq("feed_id", feed.id)
      .eq("position", position)
      .is("opened_at", null);
  }

  const why = reasonLabel(item.reason);
  return (
    <PageShell width="lg">
      <UsageTracker limited={budget.limited} />
      <WatchView
        videoId={item.externalId}
        title={item.title}
        sourceTitle={item.sourceTitle}
        channelHref={channelPageHref(item.channelId, item.href)}
        publishedAt={item.publishedAt}
        durationSeconds={item.durationSeconds}
        backHref={backHref}
        backLabel="Back to your digest"
        now={now}
        chapters={item.chapters}
        description={item.description}
        notice={why ? <p className="mb-3 text-sm text-muted">{why}</p> : undefined}
        nextHref={position + 1 < feed.item_count ? `/f/${feed.id}/${position + 1}` : undefined}
        previousHref={position > 0 && position < feed.item_count ? `/f/${feed.id}/${position - 1}` : undefined}
        extra={
          <PlaylistButton
            userId={profile.user_id}
            video={{
              id: item.externalId,
              title: item.title,
              channel: item.sourceTitle,
              channelId: item.channelId ?? null,
              publishedAt: item.publishedAt,
              duration: item.durationSeconds,
              description: item.description ?? null,
              chapters: item.chapters ?? null,
            }}
          />
        }
      />
    </PageShell>
  );
}
