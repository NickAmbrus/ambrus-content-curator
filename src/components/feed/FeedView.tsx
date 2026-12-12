import type { ReactNode } from "react";
import type { FeedCardItem, LinkCard } from "@/adapters/types";
import type { PageInfo } from "@/core/paging";
import { Card, LinkButton } from "@/components/ui";
import { plural } from "@/lib/format";
import { VideoCard } from "./VideoCard";

/**
 * One page of a digest. There is no scrolling into more content: the reader
 * presses a button to see the next page, and the last page ends the digest.
 */
export function FeedView({
  items,
  page,
  total,
  now,
  hrefForPage,
  topicLabels,
  doneNote,
  doneAction,
  linkCards,
  emptyNote,
}: {
  items: FeedCardItem[];
  page: PageInfo;
  total: number;
  now: Date;
  hrefForPage: (page: number) => string;
  topicLabels?: Record<string, string>;
  /** Shown on the finish card, for example when the next digest arrives. */
  doneNote?: ReactNode;
  doneAction?: ReactNode;
  linkCards?: LinkCard[];
  emptyNote?: ReactNode;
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
      <p className="mb-3 text-sm text-muted" aria-live="polite">
        Page {page.page} of {page.pageCount} · {plural(total, "video")} in this digest
      </p>

      <ol className="flex flex-col gap-3">
        {items.map((item) => (
          <VideoCard key={item.position} item={item} now={now} topicLabels={topicLabels} />
        ))}
      </ol>

      {page.hasNext ? (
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
          {linkCards && linkCards.length > 0 ? (
            <section className="mt-8">
              <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted">Reddit, if you want it</h2>
              <ul className="flex flex-col gap-2">
                {linkCards.map((l) => (
                  <li key={l.href}>
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-2 hover:bg-surface-2"
                    >
                      <span className="font-medium">{l.label}</span>
                      <span className="text-sm text-muted">{l.hint}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <Card className="mt-8 text-center">
            <p className="text-xl font-semibold">You&apos;re done</p>
            <p className="mt-1 text-muted">That was everything in this digest. There is nothing more to load.</p>
            {doneNote ? <p className="mt-3 text-sm text-muted">{doneNote}</p> : null}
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

      <p className="mt-8 text-center text-xs text-muted">
        Videos are provided by YouTube and play in YouTube&apos;s own player.
      </p>
    </div>
  );
}
