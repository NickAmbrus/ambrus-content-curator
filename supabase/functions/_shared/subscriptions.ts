// Importing a person's YouTube subscriptions: the pure parts. Nothing runs at import time.

// deno-lint-ignore no-explicit-any
type Json = any;

/** A person can follow this many channels. The database enforces the same number. */
export const FOLLOW_LIMIT = 150;
/** Subscription pages read in one import, 50 channels each. */
export const MAX_PAGES = 20;
/** Imports one person can start in a day. */
export const IMPORTS_PER_DAY = 5;

export interface Subscription {
  channelId: string;
  title: string;
}

const CHANNEL_ID = /^UC[\w-]{22}$/;

/** The channels of one subscriptions.list page. */
export function subscriptionChannels(body: Json): Subscription[] {
  const out: Subscription[] = [];
  for (const item of body?.items ?? []) {
    const channelId = item?.snippet?.resourceId?.channelId;
    if (typeof channelId !== "string" || !CHANNEL_ID.test(channelId)) continue;
    out.push({ channelId, title: String(item?.snippet?.title ?? "").trim().slice(0, 200) });
  }
  return out;
}

export interface ImportPlan {
  /** Channels to follow now, in the order YouTube listed them. */
  follow: Subscription[];
  /** Subscriptions the person already follows here. */
  already: number;
  /** Subscriptions left out because the follow limit is reached. */
  overLimit: number;
}

/** Decide which subscriptions to follow, given what is followed already and how many more fit. */
export function planImport(subs: Subscription[], followed: Set<string>, followedCount: number, limit = FOLLOW_LIMIT): ImportPlan {
  const unique = [...new Map(subs.map((s) => [s.channelId, s])).values()];
  const fresh = unique.filter((s) => !followed.has(s.channelId));
  const room = Math.max(0, limit - followedCount);
  return { follow: fresh.slice(0, room), already: unique.length - fresh.length, overLimit: Math.max(0, fresh.length - room) };
}
