/**
 * Every number and list that decides which videos go into a digest and in which order.
 *
 * To tune: change a value here, run `npm run preview` (add `-- --goal entertain` for a goal)
 * to see the digest it gives for the live data without storing anything, then `npm test`.
 * The goals themselves (lengths, Shorts, which kinds of channel) are in modes.ts.
 */

/** What a channel is for. "both" fits every goal. */
export type ChannelKind = "learn" | "entertain" | "both";
export const CHANNEL_KINDS = ["learn", "entertain", "both"] as const;
export const KIND_LABEL: Record<ChannelKind, string> = { learn: "Learning", entertain: "Entertainment", both: "Both" };

export const TUNING = {
  /**
   * Group 1, "this period": uploads since about one digest ago. That is a day for a daily
   * digest and a week for a weekly one. The slack covers videos that came in just before the last digest.
   */
  periodSlackHours: 3,
  /** Group 2, "the days before": this many periods back, never further than `recentMaxDays`. 3 days for a daily digest. */
  recentPeriods: 3,
  recentMaxDays: 14,
  /** Group 3, "earlier": only with "Fill up with earlier videos" switched on. Nothing older than this. */
  earlierMaxDays: 45,
  /** Most videos one channel gets inside each group, and in a whole digest. */
  perChannel: { period: 3, recent: 2, earlier: 2, total: 8 },
  /** Inside a group the channels take turns: the newest video of each channel, then the second of each. */
  mixChannels: true,
  /** Inside a group, videos that were in an earlier digest and not opened come after the ones never shown. */
  shownLast: true,
  /**
   * In these groups the channels whose videos the reader opened most in the last `days` days come first.
   * A channel with no opens follows, newest first. An empty list switches this off.
   */
  opensRank: { days: 60, groups: ["recent", "earlier"] as readonly string[] },
  /** A digest without a limit of the reader's own stops at this many videos from followed channels. */
  fillTarget: 100,
  /** A digest never holds more followed videos than this, whatever the settings say. */
  hardMax: 200,
} as const;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** How long group 1 reaches back. */
export function periodMs(periodDays: number): number {
  return Math.max(1, periodDays) * DAY + TUNING.periodSlackHours * HOUR;
}
/** How long group 2 reaches back. Never shorter than group 1. */
export function recentMs(periodDays: number): number {
  return Math.max(periodMs(periodDays), Math.min(TUNING.recentPeriods * Math.max(1, periodDays), TUNING.recentMaxDays) * DAY);
}
/** How far back the reader's opens count for the order. */
export function opensSince(now: Date): Date {
  return new Date(now.getTime() - TUNING.opensRank.days * DAY);
}
export function earlierMs(): number {
  return TUNING.earlierMaxDays * DAY;
}

/**
 * Days between two digests, from the weekdays the reader set: 1 for every day, 7 for once a week.
 * Without any digest time it is 1.
 */
export function periodDaysFrom(weekdaySets: readonly (readonly number[])[]): number {
  const days = new Set<number>();
  for (const set of weekdaySets) for (const d of set) if (Number.isInteger(d) && d >= 1 && d <= 7) days.add(d);
  return days.size === 0 ? 1 : Math.max(1, Math.min(7, Math.round(7 / days.size)));
}

// ---------------------------------------------------------------------------
// The kind of a channel
// ---------------------------------------------------------------------------

/**
 * YouTube labels every channel with topics of its own choosing (not the creator's).
 * These lists say which topics mean entertainment and which mean learning.
 * A topic in neither list ("Lifestyle", for one) says nothing.
 */
export const ENTERTAIN_TOPICS: readonly string[] = [
  "Entertainment", "Humour", "Film", "Television_program", "Performing_arts", "Music", "Video_game_culture",
  "Sport", "Hobby", "Tourism", "Vehicle", "Pet", "Food", "Professional_wrestling", "Motorsport",
];
export const LEARN_TOPICS: readonly string[] = ["Knowledge", "Business", "Technology", "Health", "Society", "Politics", "Religion", "Military", "Physical_fitness"];
/** Every topic that ends like this counts as entertainment: "Hip_hop_music", "Action_game", "Association_football". */
export const ENTERTAIN_TOPIC_ENDINGS: readonly string[] = ["_music", "_game", "_football", "_sports"];

/**
 * The second try, for channels whose topics say nothing: the category most of the channel's videos carry.
 * Creators pick it themselves, so it is less reliable. 22 (People and blogs) says nothing.
 * 1 Film, 2 Autos, 10 Music, 15 Pets, 17 Sports, 19 Travel, 20 Gaming, 23 Comedy, 24 Entertainment,
 * 25 News, 26 How-to, 27 Education, 28 Science and technology, 29 Nonprofits.
 */
export const ENTERTAIN_CATEGORIES: readonly number[] = [1, 2, 10, 15, 17, 19, 20, 23, 24, 43, 44];
export const LEARN_CATEGORIES: readonly number[] = [25, 26, 27, 28, 29];

export function isChannelKind(value: unknown): value is ChannelKind {
  return value === "learn" || value === "entertain" || value === "both";
}

/** The kind worked out from YouTube's data alone. "both" when nothing gives a verdict. */
export function autoChannelKind(topics: readonly string[] | null | undefined, mainCategory: number | null | undefined): ChannelKind {
  const list = topics ?? [];
  const fun = list.some((t) => ENTERTAIN_TOPICS.includes(t) || ENTERTAIN_TOPIC_ENDINGS.some((end) => t.endsWith(end)));
  const study = list.some((t) => LEARN_TOPICS.includes(t));
  if (fun && study) return "both";
  if (fun) return "entertain";
  if (study) return "learn";
  if (mainCategory != null && ENTERTAIN_CATEGORIES.includes(mainCategory)) return "entertain";
  if (mainCategory != null && LEARN_CATEGORIES.includes(mainCategory)) return "learn";
  return "both";
}

/** The kind a digest uses: what the reader set by hand, or the automatic one. */
export function channelKind(input: { chosen?: string | null; topics?: readonly string[] | null; mainCategory?: number | null }): ChannelKind {
  return isChannelKind(input.chosen) ? input.chosen : autoChannelKind(input.topics, input.mainCategory);
}

/** YouTube gives topics as Wikipedia addresses. This keeps the last part: ".../wiki/Hip_hop_music" becomes "Hip_hop_music". */
export function topicNames(urls: unknown): string[] {
  if (!Array.isArray(urls)) return [];
  const out: string[] = [];
  for (const u of urls) {
    if (typeof u !== "string") continue;
    let name = u.slice(u.lastIndexOf("/") + 1);
    try {
      name = decodeURIComponent(name);
    } catch {
      // Kept as it came.
    }
    name = name.trim().slice(0, 80);
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= 12) break;
  }
  return out;
}
