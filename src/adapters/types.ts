import type { Chapter, Reason } from "@/core/types";

/** One card in a digest, ready to draw. Every source adapter produces this shape. */
export interface FeedCardItem {
  /** Position in the frozen digest, starting at 0. */
  position: number;
  kind: "youtube_video";
  externalId: string;
  title: string;
  sourceTitle: string;
  publishedAt: string;
  durationSeconds: number | null;
  isShort: boolean;
  reason: Reason | string;
  opened: boolean;
  /** Where the card leads inside the app. */
  href: string;
  /** Chapters from the video's description, when it has them. */
  chapters?: Chapter[] | null;
}

/** A plain outbound link shown at the end of a digest. Used for Reddit. */
export interface LinkCard {
  label: string;
  hint: string;
  href: string;
}
