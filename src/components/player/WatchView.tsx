import type { ReactNode } from "react";
import { watchUrl } from "@/adapters/youtube";
import { LinkButton } from "@/components/ui";
import { formatDuration, timeAgo } from "@/lib/format";
import { Player } from "./Player";

/** The watch screen: the player, its controls, the title and one way back. No suggestions. */
export function WatchView({
  videoId,
  title,
  sourceTitle,
  publishedAt,
  durationSeconds,
  backHref,
  backLabel,
  now,
  notice,
}: {
  videoId: string;
  title: string;
  sourceTitle: string;
  publishedAt?: string;
  durationSeconds?: number | null;
  backHref: string;
  backLabel: string;
  now: Date;
  notice?: ReactNode;
}) {
  const meta = [sourceTitle, publishedAt ? timeAgo(publishedAt, now) : null, formatDuration(durationSeconds)]
    .filter(Boolean)
    .join(" · ");
  return (
    <div>
      {notice}
      <Player videoId={videoId} title={title} backHref={backHref} backLabel={backLabel} />
      <h1 className="mt-5 text-xl font-semibold leading-snug">{title}</h1>
      <p className="mt-1 text-sm text-muted">{meta}</p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <LinkButton href={backHref} variant="secondary">
          {backLabel}
        </LinkButton>
        <LinkButton href={watchUrl(videoId)} variant="quiet">
          Watch on YouTube
        </LinkButton>
      </div>
    </div>
  );
}
