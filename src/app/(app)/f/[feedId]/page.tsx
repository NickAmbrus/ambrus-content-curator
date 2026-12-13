import { markOpened } from "@/app/(app)/actions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FeedControls } from "@/components/app/FeedControls";
import { TimeUp } from "@/components/app/TimeUp";
import { UsageTracker } from "@/components/app/UsageTracker";
import { FeedView } from "@/components/feed/FeedView";
import { LinkButton, PageShell, PageTitle } from "@/components/ui";
import { resolveRule } from "@/core/modes";
import { getStoredPage, parsePage } from "@/core/paging";
import { localDateString, nextDue } from "@/core/schedule";
import { getBudget } from "@/lib/digest";
import { describeWhen, feedLabel, getFeed, getFeedExtras, getFeedPage } from "@/lib/feeds";
import { plural } from "@/lib/format";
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
  const showExtras = sp.p === "suggested" && feed.extra_count > 0;
  const requested = showExtras ? 1 : parsePage(sp.p);
  const budget = await getBudget(supabase, profile, now);
  const title = feedLabel(feed, localDateString(now, profile.timezone));

  // With the minutes used up only the first page opens. It shows nothing about the rest.
  if (budget.exhausted && (requested > 1 || showExtras)) {
    return (
      <PageShell>
        <PageTitle>{title}</PageTitle>
        <TimeUp limitSeconds={budget.limitSeconds} />
      </PageShell>
    );
  }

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
  const nextNote = upcoming ? `Your next digest arrives ${describeWhen(upcoming, now, profile.timezone)}.` : "No digest time is set.";

  let page = getStoredPage(feed.page_count, requested);
  let items;
  if (showExtras) {
    items = await getFeedExtras(supabase, feed);
    page = getStoredPage(1, 1);
  } else {
    const result = await getFeedPage(supabase, feed, requested);
    if (!result.page.valid) notFound();
    page = result.page;
    items = result.items;
  }

  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${
        active ? "border-accent bg-accent text-white" : "border-line bg-surface hover:bg-surface-2"
      }`}
    >
      {label}
    </Link>
  );
  const tabs =
    feed.extra_count > 0 && !budget.exhausted ? (
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Parts of this digest">
        {tab(`/f/${feed.id}`, "Your channels", !showExtras)}
        {tab(`/f/${feed.id}?p=suggested`, `Suggested (${feed.extra_count})`, showExtras)}
      </nav>
    ) : undefined;

  const rule = resolveRule(profile.feed_mode, profile.custom_modes);
  return (
    <PageShell>
      {/* With the minutes already used up the card below says so, and the banner would repeat it. */}
      <UsageTracker limited={budget.limited && !budget.exhausted} initiallyExhausted={false} />
      <PageTitle>{title}</PageTitle>

      {budget.exhausted ? null : (
        <details className="mb-5 rounded-xl border border-line bg-surface">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 text-sm">
            <span>
              <span className="text-muted">Goal:</span> <span className="font-medium">{rule.label}</span>
              {rule.suggestions === "as-set" ? (
                <span className="text-muted"> · {profile.suggest_per_page === 0 ? "no suggestions" : profile.suggest_separate ? "suggestions in their own list" : plural(profile.suggest_per_page, "suggestion") + " per page"}</span>
              ) : null}
            </span>
            <span className="text-muted">Change</span>
          </summary>
          <div className="border-t border-line p-4">
            <FeedControls profile={profile} hasChannels />
          </div>
        </details>
      )}

      <FeedView
        items={items}
        page={page}
        total={feed.item_count + feed.extra_count}
        now={now}
        hrefForPage={(p) => `/f/${feed.id}?p=${p}`}
        topicLabels={topicLabels}
        tabs={tabs}
        summary={
          showExtras
            ? `${plural(feed.extra_count, "suggested video")} from outside your channels`
            : `Page ${page.page} of ${page.pageCount} · ${plural(feed.item_count, "video")} in this digest`
        }
        timeUp={budget.exhausted ? { note: nextNote } : undefined}
        scroll={rule.shorts === "only" && !budget.exhausted ? { onStarted: markOpened.bind(null, feed.id) } : undefined}
        doneNote={showExtras ? "That was every suggestion in this digest." : nextNote}
        doneAction={
          <LinkButton href="/home" variant="secondary">
            Close this digest
          </LinkButton>
        }
      />
    </PageShell>
  );
}
