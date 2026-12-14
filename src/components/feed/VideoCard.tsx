import Link from "next/link";
import type { ReactNode } from "react";
import type { FeedCardItem } from "@/adapters/types";
import { thumbnailUrl } from "@/adapters/youtube";
import { LinkCover } from "@/components/ui/pending";
import { formatDuration, reasonLabel, timeAgo } from "@/lib/format";

export function VideoCard({
  item,
  now,
  topicLabels,
  after,
}: {
  item: FeedCardItem;
  now: Date;
  topicLabels?: Record<string, string>;
  /** Shown under the card, inside the same list row. Used for "Remove" on a playlist page. */
  after?: ReactNode;
}) {
  const duration = formatDuration(item.durationSeconds);
  const why = reasonLabel(item.reason, topicLabels);
  return (
    <li>
      <Link
        href={item.href}
        className="flex gap-3 rounded-2xl border border-line bg-surface p-3 hover:bg-surface-2 sm:gap-4 sm:p-4"
      >
        <span className="relative block w-32 shrink-0 self-start overflow-hidden rounded-lg bg-surface-2 sm:w-44">
          {/* Plain img on purpose: thumbnails come straight from YouTube and need no resizing service. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumbnailUrl(item.externalId)}
            alt=""
            width={320}
            height={180}
            loading="lazy"
            decoding="async"
            className={`aspect-video w-full object-cover ${item.opened ? "opacity-50" : ""}`}
          />
          {duration ? (
            <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-xs font-medium text-white">
              {duration}
            </span>
          ) : null}
          <LinkCover />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-3 font-medium leading-snug ${item.opened ? "text-muted" : ""}`}>{item.title}</span>
          <span className="mt-1 block truncate text-sm text-muted">{item.sourceTitle}</span>
          <span className="mt-0.5 block text-sm text-muted">
            {timeAgo(item.publishedAt, now)}
            {item.isShort ? " · Short" : ""}
            {item.opened ? " · opened" : ""}
          </span>
          {why ? <span className="mt-1.5 block text-xs text-muted">{why}</span> : null}
        </span>
      </Link>
      {after}
    </li>
  );
}
