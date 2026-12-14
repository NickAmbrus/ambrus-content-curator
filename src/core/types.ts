/** Why an item is in a digest. Shown to the reader on every card. */
export type Reason = "following" | "similar" | "trending" | `topic:${string}`;

/** Where a followed video sits in a digest: uploaded in this digest period, in the days before, earlier, or one more from a channel that had its share. */
export type FeedGroup = "period" | "recent" | "earlier" | "more";

/** A video that could go into a digest. */
export interface Candidate {
  /** How the reader met this video before: new since the last digest, earlier and never shown, or shown and not opened. */
  seen?: "new" | "earlier" | "shown";
  id: string;
  sourceId: string;
  publishedAt: string; // ISO timestamp
  durationSeconds: number | null;
  /** Final Shorts verdict from enrichment, null while unknown. */
  isShort: boolean | null;
  /** The channel's feed linked this video as /shorts/. Known immediately. */
  rssShort: boolean;
  isLive: boolean;
  embeddable: boolean | null;
  /** YouTube's category number, null while unknown. */
  categoryId?: number | null;
  /** Only needed for goals that look for words in titles. */
  title?: string | null;
  /** What the channel is for. Goals that name kinds leave other followed channels out. Unknown counts as "both". */
  channelKind?: "learn" | "entertain" | "both";
  /** Videos of this channel the reader opened lately. Decides the order of the channels in the days before the current period. */
  channelOpens?: number;
  reason: Reason;
}

export interface FeedEntry {
  id: string;
  reason: Reason;
  /** 1-based page of the digest. 0 means the separate list of suggestions. */
  page: number;
}

/** One chapter of a video: where it starts, in seconds, and its name. */
export interface Chapter {
  t: number;
  title: string;
}
