import type { ReactNode } from "react";
import type { FeedCardItem } from "@/adapters/types";
import type { PageInfo } from "@/core/paging";
import { Card, LinkButton } from "@/components/ui";
import { channelPageHref } from "@/core/search";
import { ScrollFeed } from "./ScrollFeed";
import { VideoCard } from "./VideoCard";

/**
 * One page of a digest. There is no scrolling into more content: the reader
 * presses a button to see the next page, and the last page ends the digest.
 *
 * When today's time is used up the page shows what it has and nothing about
 * the rest: no page count, no next page, only when the next digest arrives.
 */
export function FeedView({
  items,
  page,
  total,
  now,
  hrefForPage,
  topicLabels,
  summary,
  doneNote,
  doneAction,
  emptyNote,
  timeUp,
  tabs,
  scroll,
}: {
  items: FeedCardItem[];
  page: PageInfo;
  total: number;
  now: Date;
  hrefForPage: (page: number) => string;
  topicLabels?: Record<string, string>;
  /** The line above the list. Defaults to "Page 1 of 3". */
  summary?: ReactNode;
  /** Shown on the end card, for example when the next digest arrives. */
  doneNote?: ReactNode;
  doneAction?: ReactNode;
  emptyNote?: ReactNode;
  /** Set when today's minutes are used up. The text says when the next digest arrives. */
  timeUp?: { note: ReactNode };
  /** Shown when the digest keeps its suggestions in their own list. */
  tabs?: ReactNode;
  /** Show the page as a column of players: the one on screen plays. Used by the Quick scroll goal. */
  scroll?: { onStarted?: (position: number) => void };
}) {
  if (total === 0) {
    return (
      <Card className="text-center">
        <p className="text-lg font-semibold">Nothing new this time</p>
        <p className="mt-1 text-muted">{emptyNote ?? "The channels you follow have not published anything since your last digest."}</p>
        {doneAction ? <div className="mt-4 flex justify-center">{doneAction}</div> : null}
      </Card>
    );
  }

  return (
    <div>
      {tabs}
      {timeUp ? null : (
        <p className="mb-3 text-sm text-muted" aria-live="polite">
          {summary ?? `Page ${page.page} of ${page.pageCount}`}
        </p>
      )}

      {scroll ? (
        <ScrollFeed
          onStarted={scroll.onStarted}
          items={items.map((i) => ({
            position: i.position,
            videoId: i.externalId,
            title: i.title,
            sourceTitle: i.sourceTitle,
            channelHref: channelPageHref(i.channelId, hrefForPage(page.page)),
            upright: i.isShort,
            href: i.href,
          }))}
        />
      ) : (
        <ol className="flex flex-col gap-3">
          {items.map((item) => (
            <VideoCard key={item.position} item={item} now={now} topicLabels={topicLabels} />
          ))}
        </ol>
      )}

      {timeUp ? (
        <Card className="mt-8 text-center">
          <p className="text-xl font-semibold">That&apos;s your time for today</p>
          <p className="mt-1 text-muted">{timeUp.note}</p>
          {doneAction ? <div className="mt-4 flex justify-center">{doneAction}</div> : null}
        </Card>
      ) : page.hasNext ? (
        <nav className="mt-6 flex flex-col gap-3" aria-label="Pages">
          <LinkButton href={hrefForPage(page.page + 1)} full>
            Next page ({page.page + 1} of {page.pageCount})
          </LinkButton>
          {page.hasPrev ? (
            <LinkButton href={hrefForPage(page.page - 1)} variant="quiet" full>
              Previous page
            </LinkButton>
          ) : null}
        </nav>
      ) : (
        <>
          <Card className="mt-8 text-center">
            <p className="text-xl font-semibold">The end</p>
            {doneNote ? <p className="mt-1 text-muted">{doneNote}</p> : null}
            {doneAction ? <div className="mt-4 flex justify-center">{doneAction}</div> : null}
          </Card>
          {page.hasPrev ? (
            <nav className="mt-3" aria-label="Pages">
              <LinkButton href={hrefForPage(page.page - 1)} variant="quiet" full>
                Previous page
              </LinkButton>
            </nav>
          ) : null}
        </>
      )}

      {/* YouTube's rules for apps ask that pages showing its videos name YouTube as the source. */}
      <p className="mt-8 text-center text-xs text-muted">Videos from YouTube.</p>
    </div>
  );
}
