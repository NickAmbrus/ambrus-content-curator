import type { Metadata } from "next";
import Form from "next/form";
import type { FeedCardItem } from "@/adapters/types";
import { VideoCard } from "@/components/feed/VideoCard";
import { Card, Input, PageShell, PageTitle } from "@/components/ui";
import { SubmitButton } from "@/components/ui/pending";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Search" };

const LIMIT = 40;

/**
 * Search in the videos of the channels you follow. It looks through what the
 * app already holds (about the last 90 days), so it costs nothing and has no
 * daily allowance. It does not search the whole of YouTube.
 */
export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 80);
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const now = new Date();

  let results: FeedCardItem[] | null = null;
  let channelCount = 0;
  if (q) {
    const { data: follows } = await supabase.from("follows").select("source_id").eq("user_id", profile.user_id);
    const ids = (follows ?? []).map((f) => f.source_id);
    channelCount = ids.length;
    results = [];
    if (ids.length > 0) {
      let query = supabase
        .from("items")
        .select("id, external_id, title, published_at, duration_seconds, is_short, sources(title)")
        .in("source_id", ids)
        .eq("is_live", false)
        .or("embeddable.is.null,embeddable.eq.true");
      if (profile.hide_shorts) query = query.eq("is_short", false);
      for (const word of q.split(/\s+/).filter(Boolean).slice(0, 5)) {
        query = query.ilike("title", `%${word.replace(/[%_\\]/g, "\\$&")}%`);
      }
      const { data } = await query.order("published_at", { ascending: false }).limit(LIMIT);
      results = (data ?? []).map((r, position) => ({
        position,
        kind: "youtube_video" as const,
        externalId: r.external_id,
        title: r.title,
        sourceTitle: r.sources?.title ?? "",
        publishedAt: r.published_at,
        durationSeconds: r.duration_seconds,
        isShort: r.is_short === true,
        reason: "following",
        opened: false,
        href: `/v/${r.id}?q=${encodeURIComponent(q)}`,
      }));
    }
  }

  return (
    <PageShell>
      <PageTitle sub="Looks through the videos of the channels you follow, about the last 90 days.">Search</PageTitle>
      <Form action="/search" className="flex gap-2">
        <Input type="search" name="q" defaultValue={q} required maxLength={80} placeholder="A word from the title" aria-label="Search words" autoFocus={!q} className="min-w-0 flex-1" />
        <SubmitButton pendingLabel="Searching">Search</SubmitButton>
      </Form>

      {results == null ? null : results.length === 0 ? (
        <Card className="mt-6 text-center">
          <p className="text-lg font-semibold">Nothing found</p>
          <p className="mt-1 text-muted">
            {channelCount === 0
              ? "You follow no channels yet."
              : `No video title from your ${channelCount} channels has ${q.includes(" ") ? "all of these words" : "this word"}. The search covers titles only.`}
          </p>
        </Card>
      ) : (
        <>
          <p className="mb-3 mt-6 text-sm text-muted" aria-live="polite">
            {results.length === LIMIT ? `The ${LIMIT} newest videos that match` : `${results.length} ${results.length === 1 ? "video" : "videos"}`}, newest first
          </p>
          <ol className="flex flex-col gap-3">
            {results.map((item) => (
              <VideoCard key={item.position} item={item} now={now} />
            ))}
          </ol>
          <p className="mt-8 text-center text-xs text-muted">Videos from YouTube.</p>
        </>
      )}
    </PageShell>
  );
}
