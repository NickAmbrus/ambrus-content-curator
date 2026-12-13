import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { subredditLinks } from "@/adapters/reddit-links";
import { TimeUp } from "@/components/app/TimeUp";
import { UsageTracker } from "@/components/app/UsageTracker";
import { FeedView } from "@/components/feed/FeedView";
import { LinkButton, PageShell, PageTitle } from "@/components/ui";
import { parsePage } from "@/core/paging";
import { localDateString, nextDue } from "@/core/schedule";
import { getBudget } from "@/lib/digest";
import { describeWhen, feedLabel, getFeed, getFeedPage } from "@/lib/feeds";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Digest" };

export default async function FeedPage({
  params,
  searchParams,
}: {
  params: Promise<{ feedId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { feedId } = await params;
  const sp = await searchParams;
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const feed = await getFeed(supabase, feedId);
  if (!feed) notFound();

  const now = new Date();
  const requested = parsePage(sp.p);
  const budget = await getBudget(supabase, profile, now);
  const title = feedLabel(feed, localDateString(now, profile.timezone));

  // The first page stays readable so the digest can be seen; further pages need time left.
  if (budget.exhausted && requested > 1) {
    return (
      <PageShell>
        <PageTitle>{title}</PageTitle>
        <TimeUp limitSeconds={budget.limitSeconds} />
      </PageShell>
    );
  }

  const { page, items } = await getFeedPage(supabase, feed, requested);
  if (!page.valid) notFound();

  const [{ data: topics }, { data: schedules }] = await Promise.all([
    supabase.from("topics").select("id, label"),
    supabase.from("schedules").select("local_time, weekdays, enabled"),
  ]);
  const topicLabels = Object.fromEntries((topics ?? []).map((t) => [t.id, t.label]));
  const upcoming = (schedules ?? [])
    .filter((s) => s.enabled)
    .map((s) => nextDue({ localTime: s.local_time, weekdays: s.weekdays }, profile.timezone, now))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime())[0];

  return (
    <PageShell>
      {budget.limited ? <UsageTracker initiallyExhausted={budget.exhausted} /> : null}
      <PageTitle>{title}</PageTitle>
      <FeedView
        items={items}
        page={page}
        total={feed.item_count}
        now={now}
        hrefForPage={(p) => `/f/${feed.id}?p=${p}`}
        topicLabels={topicLabels}
        linkCards={profile.subreddits.length > 0 ? subredditLinks(profile.subreddits) : undefined}
        doneNote={upcoming ? `Your next digest arrives ${describeWhen(upcoming, now, profile.timezone)}.` : undefined}
        doneAction={
          <LinkButton href="/home" variant="secondary">
            Close this digest
          </LinkButton>
        }
      />
    </PageShell>
  );
}
