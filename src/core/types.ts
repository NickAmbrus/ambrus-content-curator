/** Why an item is in a digest. Shown to the reader on every card. */
export type Reason = "following" | "similar" | "trending" | `topic:${string}`;

export type DiscoveryLevel = "off" | "low" | "medium";

/** A video that could go into a digest. */
export interface Candidate {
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
  reason: Reason;
}

export interface FeedEntry {
  id: string;
  reason: Reason;
}

/** One chapter of a video: where it starts, in seconds, and its name. */
export interface Chapter {
  t: number;
  title: string;
}
