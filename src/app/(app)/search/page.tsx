import type { Metadata } from "next";
import Form from "next/form";
import type { FeedCardItem } from "@/adapters/types";
import { VideoCard } from "@/components/feed/VideoCard";
import { Card, Input, LinkButton, Notice, PageShell, PageTitle } from "@/components/ui";
import { SubmitButton } from "@/components/ui/pending";
import Link from "next/link";
import { normalizeQuery, SEARCH_CHANNELS, searchPage, SEARCH_TOTAL, youtubeSearchUrl } from "@/core/search";
import { youtubeSearch } from "@/lib/search";
import { createClient, requireOnboarded, type Db, type Profile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Search" };

const CHANNEL_LIMIT = 12;

/** Titles of the videos the app already holds from the channels this person follows. Free, used when YouTube search is at its limit. */
async function channelMatches(supabase: Db, profile: Profile, q: string): Promise<FeedCardItem[]> {
  const { data: follows } = await supabase.from("follows").select("source_id").eq("user_id", profile.user_id);
  const ids = (follows ?? []).map((f) => f.source_id);
  if (ids.length === 0) return [];
  let query = supabase
    .from("items")
    .select("id, external_id, title, published_at, duration_seconds, is_short, sources(title)")
    .in("source_id", ids)
    .eq("is_live", false)
    .or("embeddable.is.null,embeddable.eq.true");
  if (profile.hide_shorts) query = query.eq("is_short", false);
  for (const word of q.split(" ").filter(Boolean).slice(0, 5)) {
    query = query.ilike("title", `%${word.replace(/[%_\\]/g, "\\$&")}%`);
  }
  const { data } = await query.order("published_at", { ascending: false }).limit(CHANNEL_LIMIT);
  return (data ?? []).map((r, position) => ({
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

/**
 * Search across YouTube. A search shows the top 12 videos on two pages of 6 and
 * then hands over to YouTube, because every new search uses a large part of the
 * daily allowance YouTube gives the app. A repeated search is answered from the
 * app's own store and uses none.
 */
export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const typed = (typeof sp.q === "string" ? sp.q : "").replace(/\s+/g, " ").trim().slice(0, 80);
  const q = normalizeQuery(typed);
  const wantedPage = Number.parseInt(typeof sp.p === "string" ? sp.p : "1", 10);
  const forCreator = sp.creator === "1";
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const now = new Date();

  const answer = q ? await youtubeSearch(supabase, q) : null;
  const page = answer?.ok ? searchPage(answer.results, profile.hide_shorts, wantedPage) : null;
  const fallback = answer && !answer.ok ? await channelMatches(supabase, profile, q) : [];
  const pageHref = (n: number) => `/search?q=${encodeURIComponent(typed)}${n > 1 ? `&p=${n}` : ""}`;

  return (
    <PageShell>
      <PageTitle sub={`Searches YouTube and shows matching channels and the top ${SEARCH_TOTAL} videos.`}>Search</PageTitle>
      {forCreator && !q ? <p className="mb-3 text-sm">Type the creator&apos;s name. Matching channels come first in the results.</p> : null}
      <Form action="/search" className="flex gap-2">
        <Input key={typed} type="search" name="q" defaultValue={typed} required maxLength={80} placeholder={forCreator ? "Creator's name" : "Search YouTube"} aria-label="Search words" autoFocus={!q} className="min-w-0 flex-1" />
        <SubmitButton pendingLabel="Searching">Search</SubmitButton>
      </Form>

      {answer && !answer.ok ? (
        <div className="mt-6">
          <Notice>{answer.message}</Notice>
          {fallback.length > 0 ? (
            <>
              <p className="mb-3 mt-6 text-sm text-muted">From the channels you follow, newest first</p>
              <ol className="flex flex-col gap-3">
                {fallback.map((item) => (
                  <VideoCard key={item.position} item={item} now={now} />
                ))}
              </ol>
            </>
          ) : null}
          <nav className="mt-6" aria-label="More">
            <LinkButton href={youtubeSearchUrl(typed)} variant="secondary" full>
              Search on YouTube
            </LinkButton>
          </nav>
        </div>
      ) : null}

      {answer?.ok && answer.channels.length > 0 && (page?.page ?? 1) === 1 ? (
        <section className="mt-6" aria-label="Channels">
          <p className="mb-3 text-sm text-muted">Channels</p>
          <ul className="flex flex-col gap-2">
            {answer.channels.slice(0, SEARCH_CHANNELS).map((c) => (
              <li key={c.id}>
                <Link href={`/c/${c.id}?q=${encodeURIComponent(typed)}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 hover:bg-surface-2">
                  {c.thumbnail ? (
                    // Plain img on purpose: the picture comes straight from YouTube.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.thumbnail} alt="" width={48} height={48} loading="lazy" referrerPolicy="no-referrer" className="h-12 w-12 shrink-0 rounded-full bg-surface-2 object-cover" />
                  ) : (
                    <span className="h-12 w-12 shrink-0 rounded-full bg-surface-2" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.title}</span>
                    <span className="block truncate text-sm text-muted">{c.description || "Channel"}</span>
                  </span>
                  <span className="shrink-0 text-sm text-muted">Channel</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {page && page.total === 0 ? (
        <Card className="mt-6 text-center">
          <p className="text-lg font-semibold">Nothing found</p>
          <p className="mt-1 text-muted">YouTube has no video for {q.includes(" ") ? "these words" : "this word"} that can play here.</p>
          <div className="mt-4 flex justify-center">
            <LinkButton href={youtubeSearchUrl(typed)} variant="secondary">
              Search on YouTube
            </LinkButton>
          </div>
        </Card>
      ) : null}

      {page && page.total > 0 ? (
        <>
          <p className="mb-3 mt-6 text-sm text-muted" aria-live="polite">
            Videos · page {page.page} of {page.pageCount} · top {page.total} on YouTube
          </p>
          <ol className="flex flex-col gap-3">
            {page.items.map((r, i) => (
              <VideoCard
                key={r.id}
                now={now}
                item={{
                  position: (page.page - 1) * 6 + i,
                  kind: "youtube_video",
                  externalId: r.id,
                  title: r.title,
                  sourceTitle: r.channel,
                  publishedAt: r.publishedAt,
                  durationSeconds: r.duration,
                  isShort: r.isShort,
                  reason: "following",
                  opened: false,
                  href: `/y/${r.id}?q=${encodeURIComponent(typed)}${page.page > 1 ? `&p=${page.page}` : ""}`,
                }}
              />
            ))}
          </ol>
          <nav className="mt-6 flex flex-col gap-3" aria-label="Pages">
            {page.page < page.pageCount ? (
              <LinkButton href={pageHref(page.page + 1)} full>
                Next page ({page.page + 1} of {page.pageCount})
              </LinkButton>
            ) : (
              <LinkButton href={youtubeSearchUrl(typed)} full>
                Continue on YouTube
              </LinkButton>
            )}
            {page.page > 1 ? (
              <LinkButton href={pageHref(page.page - 1)} variant="quiet" full>
                Previous page
              </LinkButton>
            ) : null}
          </nav>
          <p className="mt-8 text-center text-xs text-muted">
            Videos from YouTube. YouTube gives the app about 80 new searches a day for everyone together. Page 2 and a search repeated within a day use none.
          </p>
        </>
      ) : null}
    </PageShell>
  );
}
