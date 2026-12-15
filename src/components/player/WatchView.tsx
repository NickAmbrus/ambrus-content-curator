import Link from "next/link";
import type { ReactNode } from "react";
import { watchUrl } from "@/adapters/youtube";
import { LinkButton } from "@/components/ui";
import { LinkSpinner } from "@/components/ui/pending";
import type { Chapter } from "@/core/types";
import { formatDuration, timeAgo } from "@/lib/format";
import { Player } from "./Player";

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/g;

/** Plain text with its web addresses turned into links that open in a new tab. */
function Linkified({ text }: { text: string }) {
  return (
    <>
      {text.split(URL_PATTERN).map((part, i) => {
        if (i % 2 === 0) return part;
        const href = part.replace(/[.,;:!?)\]]+$/, "");
        return (
          <span key={i}>
            <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline">
              {href}
            </a>
            {part.slice(href.length)}
          </span>
        );
      })}
    </>
  );
}

/** The watch screen: the player, its controls, the title, one way back and the chapters. No suggestions. */
export function WatchView({
  videoId,
  title,
  sourceTitle,
  channelHref,
  publishedAt,
  durationSeconds,
  backHref,
  backLabel,
  now,
  notice,
  chapters,
  description,
  extra,
  nextHref,
  previousHref,
}: {
  videoId: string;
  title: string;
  sourceTitle: string;
  /** The channel's page inside the app. With it the channel name under the video is a link. */
  channelHref?: string;
  publishedAt?: string;
  durationSeconds?: number | null;
  backHref: string;
  backLabel: string;
  now: Date;
  notice?: ReactNode;
  chapters?: Chapter[] | null;
  /** The video's own description. Shown folded, so links in it are within reach. */
  description?: string | null;
  /** Shown right under the title line. Used for "Add to playlist". */
  extra?: ReactNode;
  /** The next and the previous video of the same digest, for Shift+N and Shift+P. */
  nextHref?: string;
  previousHref?: string;
}) {
  const linked = Boolean(channelHref && sourceTitle);
  const meta = [linked ? null : sourceTitle, publishedAt ? timeAgo(publishedAt, now) : null, formatDuration(durationSeconds)]
    .filter(Boolean)
    .join(" · ");
  return (
    <div>
      {notice}
      <Player videoId={videoId} title={title} backHref={backHref} backLabel={backLabel} chapters={chapters} nextHref={nextHref} previousHref={previousHref}>
        <h1 className="mt-5 text-xl font-semibold leading-snug">{title}</h1>
        {linked ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <Link href={channelHref as string} className="inline-flex min-h-11 items-center gap-2 font-medium text-text underline" aria-label={`${sourceTitle}: open the channel`}>
              {sourceTitle}
              <LinkSpinner className="size-4" />
            </Link>
            {meta ? <span>· {meta}</span> : null}
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">{meta}</p>
        )}
        {extra}
        {description && description.trim() ? (
          <details className="mt-3 rounded-xl border border-line bg-surface">
            <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 text-sm font-medium">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h10" />
              </svg>
              Open description
            </summary>
            <p className="whitespace-pre-wrap break-words border-t border-line px-4 py-3 text-sm leading-relaxed">
              <Linkified text={description.trim()} />
            </p>
          </details>
        ) : null}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <LinkButton href={backHref} variant="secondary">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mr-2">
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
            {backLabel}
          </LinkButton>
          <LinkButton href={watchUrl(videoId)} variant="quiet">
            Watch on YouTube
          </LinkButton>
        </div>
      </Player>
    </div>
  );
}
