import type { Chapter, Reason } from "@/core/types";

/** One card in a digest, ready to draw. Every source adapter produces this shape. */
export interface FeedCardItem {
  /** Position in the frozen digest, starting at 0. */
  position: number;
  /** Page of the digest this card is on. 0 means the separate list of suggestions. */
  page?: number;
  kind: "youtube_video";
  externalId: string;
  title: string;
  sourceTitle: string;
  /** The channel's id on YouTube, when known. The channel name then leads to its page in the app. */
  channelId?: string | null;
  publishedAt: string;
  durationSeconds: number | null;
  isShort: boolean;
  reason: Reason | string;
  opened: boolean;
  /** Where the card leads inside the app. */
  href: string;
  /** Chapters from the video's description, when it has them. */
  chapters?: Chapter[] | null;
  /** The video's own description. Loaded for the watch screen only. */
  description?: string | null;
}

/** A plain outbound link. Used for Reddit on the Focus Feed page. */
export interface LinkCard {
  label: string;
  hint: string;
  href: string;
}
