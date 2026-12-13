import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TimeUp } from "@/components/app/TimeUp";
import { UsageTracker } from "@/components/app/UsageTracker";
import { WatchView } from "@/components/player/WatchView";
import { PageShell } from "@/components/ui";
import { normalizeQuery, type SearchResult } from "@/core/search";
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
  const back = typed ? `/search?q=${encodeURIComponent(typed)}${p > 1 ? `&p=${p}` : ""}` : "/search";
  const { profile } = await requireOnboarded();
  const q = normalizeQuery(typed);
  if (!q || !/^[\w-]{11}$/.test(videoId)) redirect("/search");

  const { data: stored } = await createAdminClient().from("search_cache").select("results").eq("query", q).maybeSingle();
  const video = ((stored?.results ?? []) as unknown as SearchResult[]).find((r) => r.id === videoId);
  // The stored answer is gone after a week. The search page fetches it again.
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
        backLabel="Back to the search"
        now={now}
        chapters={video.chapters}
        description={video.description}
      />
    </PageShell>
  );
}
