import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TimeUp } from "@/components/app/TimeUp";
import { UsageTracker } from "@/components/app/UsageTracker";
import { PlaylistButton } from "@/components/player/PlaylistButton";
import { WatchView } from "@/components/player/WatchView";
import { PageShell } from "@/components/ui";
import { channelPageHref } from "@/core/search";
import type { Chapter } from "@/core/types";
import { getBudget } from "@/lib/digest";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Watch" };

/** A video opened from search. Only videos of channels the reader follows can be opened here. */
export default async function SearchWatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { profile } = await requireOnboarded();
  const supabase = await createClient();

  const { data: item } = await supabase
    .from("items")
    .select("id, source_id, external_id, title, description, published_at, duration_seconds, chapters, sources(title, external_id)")
    .eq("id", id)
    .maybeSingle();
  if (!item) notFound();
  const { data: follow } = await supabase
    .from("follows")
    .select("source_id")
    .eq("user_id", profile.user_id)
    .eq("source_id", item.source_id)
    .maybeSingle();
  if (!follow) notFound();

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
        videoId={item.external_id}
        title={item.title}
        sourceTitle={item.sources?.title ?? ""}
        channelHref={channelPageHref(item.sources?.external_id, `/v/${item.id}${q ? `?q=${encodeURIComponent(q)}` : ""}`)}
        publishedAt={item.published_at}
        durationSeconds={item.duration_seconds}
        backHref={q ? `/search?q=${encodeURIComponent(q)}` : "/search"}
        backLabel="Back to the search"
        now={now}
        chapters={item.chapters as unknown as Chapter[] | null}
        description={item.description}
        extra={
          <PlaylistButton
            userId={profile.user_id}
            video={{
              id: item.external_id,
              title: item.title,
              channel: item.sources?.title ?? "",
              channelId: item.sources?.external_id ?? null,
              publishedAt: item.published_at,
              duration: item.duration_seconds,
              description: item.description,
              chapters: item.chapters as unknown as Chapter[] | null,
            }}
          />
        }
      />
    </PageShell>
  );
}
