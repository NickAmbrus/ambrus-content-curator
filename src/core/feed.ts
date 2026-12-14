import { MODE_RULES, type ModeRule } from "./modes";
import { treatAsShort } from "./shorts";
import { earlierMs, periodMs, recentMs, TUNING } from "./tuning";
import type { Candidate, FeedEntry, FeedGroup } from "./types";

export interface FeedOptions {
  hideShorts: boolean;
  /** Most videos from followed channels in one digest. Null means no limit of the reader's own. */
  maxItems: number | null;
  /** Videos from followed channels on one page. */
  followedPerPage: number;
  /** Suggested videos on one page. 0 switches suggestions off. */
  suggestedPerPage: number;
  /** Suggestions get their own list (page 0) and the pages hold followed channels only. */
  separateSuggestions?: boolean;
  trending: boolean;
  /** Item ids this person already received in earlier digests. */
  alreadyDelivered?: ReadonlySet<string>;
  /** At most this many videos from one channel inside each group. Defaults to the numbers in tuning.ts. */
  perSourceCap?: number;
  /** At most this many videos from one channel in a whole digest. */
  fillPerSourceCap?: number;
  /** Stop at this many videos from followed channels when the reader set no limit. */
  fillTarget?: number;
  /** The moment the digest is built. Defaults to the newest upload among the candidates. */
  now?: Date;
  /** Days between two digests of this reader: 1 for daily, 7 for weekly. */
  periodDays?: number;
  /** What the feed is for. Defaults to everything new. */
  rule?: ModeRule;
}

/** A digest never holds more followed videos than this, whatever the settings say. */
export const HARD_MAX_FOLLOWED = TUNING.hardMax;
/** A digest stops here unless the reader set a limit of their own. */
export const FILL_TARGET = TUNING.fillTarget;
/** A separate list of suggestions never holds more than this. */
export const MAX_SEPARATE_SUGGESTIONS = 12;

function newestFirst(a: Candidate, b: Candidate): number {
  if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function capPerSource(sorted: Candidate[], cap: number): Candidate[] {
  const seen = new Map<string, number>();
  return sorted.filter((c) => {
    const n = seen.get(c.sourceId) ?? 0;
    if (n >= cap) return false;
    seen.set(c.sourceId, n + 1);
    return true;
  });
}

/** Take items in turn from each group so that no single topic fills the slots. */
function roundRobin(groups: Candidate[][], limit: number): Candidate[] {
  const out: Candidate[] = [];
  for (let i = 0; out.length < limit; i++) {
    let took = false;
    for (const g of groups) {
      if (i < g.length && out.length < limit) {
        out.push(g[i]);
        took = true;
      }
    }
    if (!took) break;
  }
  return out;
}

export interface OrderOptions {
  nowMs: number;
  periodDays: number;
  /** Videos a goal puts first inside their group. */
  comesFirst?: (c: Candidate) => boolean;
  perGroupCap?: number;
  totalCap?: number;
}

/** Channels take turns: the first video of each channel, then the second of each. The order of the first videos is kept. */
function takeTurns(sorted: Candidate[]): Candidate[] {
  const byChannel = new Map<string, Candidate[]>();
  for (const c of sorted) {
    const list = byChannel.get(c.sourceId);
    if (list) list.push(c);
    else byChannel.set(c.sourceId, [c]);
  }
  return roundRobin([...byChannel.values()], sorted.length);
}

/**
 * The order of the videos from followed channels. Three groups by upload time, one after the other:
 * this digest period, the days before, and earlier. Inside a group the videos never shown come first,
 * then newest first, each channel gets a fixed share and the channels take turns.
 * In the days before and earlier, the channels the reader opened most lately lead the turns.
 * What a channel has beyond its share follows at the very end. All numbers are in tuning.ts.
 */
export function orderFollowed(followed: readonly Candidate[], o: OrderOptions): { c: Candidate; group: FeedGroup }[] {
  const limits = [periodMs(o.periodDays), recentMs(o.periodDays), earlierMs()];
  const names: FeedGroup[] = ["period", "recent", "earlier"];
  const caps = o.perGroupCap != null ? [o.perGroupCap, o.perGroupCap, o.perGroupCap] : [TUNING.perChannel.period, TUNING.perChannel.recent, TUNING.perChannel.earlier];
  const totalCap = Math.max(caps[0], o.totalCap ?? TUNING.perChannel.total);
  const first = o.comesFirst ?? (() => false);
  const shown = (c: Candidate) => (TUNING.shownLast && c.seen === "shown" ? 1 : 0);
  const opens = (c: Candidate) => c.channelOpens ?? 0;
  const inGroup = (byOpens: boolean) => (a: Candidate, b: Candidate) =>
    shown(a) - shown(b) || Number(first(b)) - Number(first(a)) || (byOpens ? opens(b) - opens(a) : 0) || newestFirst(a, b);

  const groups: Candidate[][] = [[], [], []];
  for (const c of followed) {
    const age = o.nowMs - Date.parse(c.publishedAt);
    const g = limits.findIndex((limit) => age <= limit);
    if (g >= 0) groups[g].push(c);
  }
  const perChannel = new Map<string, number>();
  const out: { c: Candidate; group: FeedGroup }[] = [];
  const over: Candidate[] = [];
  groups.forEach((list, g) => {
    const inThisGroup = new Map<string, number>();
    const picked: Candidate[] = [];
    for (const c of list.sort(inGroup(TUNING.opensRank.groups.includes(names[g])))) {
      const here = inThisGroup.get(c.sourceId) ?? 0;
      const all = perChannel.get(c.sourceId) ?? 0;
      if (here >= caps[g] || all >= totalCap) {
        over.push(c);
        continue;
      }
      inThisGroup.set(c.sourceId, here + 1);
      perChannel.set(c.sourceId, all + 1);
      picked.push(c);
    }
    for (const c of TUNING.mixChannels ? takeTurns(picked) : picked) out.push({ c, group: names[g] });
  });
  for (const c of over) {
    const all = perChannel.get(c.sourceId) ?? 0;
    if (all >= totalCap) continue;
    perChannel.set(c.sourceId, all + 1);
    out.push({ c, group: "more" });
  }
  return out;
}

/**
 * Build one digest. There is no ranking by popularity: followed channels come
 * in the order of `orderFollowed` (newest uploads first, channels taking turns,
 * older videos led by the channels the reader opens most), and suggestions are taken in turn from each source of
 * suggestions. A feed goal (see modes.ts) narrows what goes in by length, kind
 * of video and kind of channel, and may put some videos first.
 *
 * Every page holds up to `followedPerPage` videos from followed channels and
 * up to `suggestedPerPage` suggestions after them. With separate suggestions
 * the pages hold followed channels only and the suggestions sit on page 0.
 *
 * The result is a frozen, ordered list with a page number on every entry, so
 * a digest never changes or grows after it has been delivered. A day with
 * nothing new from followed channels produces no digest.
 */
export function buildFeed(candidates: readonly Candidate[], opts: FeedOptions): FeedEntry[] {
  return explainFeed(candidates, opts).map(({ id, reason, page }) => ({ id, reason, page }));
}

/** As buildFeed, with the group of every followed video. The preview tool prints it. */
export function explainFeed(candidates: readonly Candidate[], opts: FeedOptions): (FeedEntry & { group: FeedGroup | null })[] {
  const perPage = Math.max(1, Math.floor(opts.followedPerPage));
  const extraPerPage = Math.max(0, Math.floor(opts.suggestedPerPage));
  const maxFollowed = Math.min(HARD_MAX_FOLLOWED, opts.maxItems == null ? HARD_MAX_FOLLOWED : Math.max(0, Math.floor(opts.maxItems)));
  if (maxFollowed === 0) return [];
  const delivered = opts.alreadyDelivered ?? new Set<string>();
  const rule = opts.rule ?? MODE_RULES.all;
  const preferred = new Set(rule.prefer ?? []);
  const firstWords = rule.firstWords ?? [];
  const skipWords = rule.skipWords ?? [];
  const kinds = rule.kinds ?? [];
  const titleHas = (c: Candidate, words: readonly string[]) => {
    if (words.length === 0 || !c.title) return false;
    const t = c.title.toLowerCase();
    return words.some((w) => t.includes(w));
  };

  // 1. Drop what must never be shown, and what the chosen goal leaves out.
  const usable = candidates.filter((c) => {
    if (delivered.has(c.id) || c.isLive || c.embeddable === false) return false;
    if (titleHas(c, skipWords)) return false;
    if (kinds.length > 0 && c.reason === "following" && c.channelKind != null && c.channelKind !== "both" && !kinds.includes(c.channelKind)) return false;
    const short = treatAsShort(c);
    if (rule.shorts === "only") return short;
    if (short && (rule.shorts === "never" || opts.hideShorts)) return false;
    if (rule.minSeconds != null && (c.durationSeconds == null || c.durationSeconds < rule.minSeconds)) return false;
    if (rule.maxSeconds != null && (c.durationSeconds == null || c.durationSeconds > rule.maxSeconds)) return false;
    return true;
  });

  // 2. One entry per video. A followed channel wins over a suggestion.
  const byId = new Map<string, Candidate>();
  for (const c of usable) {
    const prev = byId.get(c.id);
    if (!prev || (prev.reason !== "following" && c.reason === "following")) byId.set(c.id, c);
  }
  const unique = [...byId.values()];

  const followed = unique.filter((c) => c.reason === "following");
  // A digest needs at least one video that was never in a digest before.
  if (!followed.some((c) => c.seen !== "shown")) return [];
  const nowMs = opts.now ? opts.now.getTime() : Math.max(...followed.map((c) => Date.parse(c.publishedAt)));
  const ordered = orderFollowed(followed, {
    nowMs,
    periodDays: opts.periodDays ?? 1,
    comesFirst: firstWords.length > 0 ? (c) => titleHas(c, firstWords) : undefined,
    perGroupCap: opts.perSourceCap,
    totalCap: opts.fillPerSourceCap,
  });
  const inPeriod = ordered.filter((e) => e.group === "period").length;
  const target = Math.max(inPeriod, opts.maxItems == null ? (opts.fillTarget ?? FILL_TARGET) : maxFollowed);
  const placed = ordered.slice(0, Math.min(target, maxFollowed));
  const following = placed.map((e) => e.c);
  const groupOf = new Map(placed.map((e) => [e.c.id, e.group]));
  if (following.length === 0) return [];
  const pages = Math.ceil(following.length / perPage);

  // 3. Suggestions: a fixed number per page, only if the goal and the reader allow them.
  const wanted =
    rule.suggestions !== "as-set" || extraPerPage === 0
      ? 0
      : opts.separateSuggestions
        ? Math.min(MAX_SEPARATE_SUGGESTIONS, extraPerPage * pages)
        : extraPerPage * pages;

  let extras: Candidate[] = [];
  if (wanted > 0) {
    const followedSources = new Set(following.map((c) => c.sourceId));
    // With a goal that names categories, a suggestion must belong to one of them.
    const pool = unique.filter(
      (c) => c.reason !== "following" && !followedSources.has(c.sourceId) && (preferred.size === 0 || (c.categoryId != null && preferred.has(c.categoryId))),
    );
    const groups = new Map<string, Candidate[]>();
    for (const c of pool) {
      if (c.reason === "trending" && !opts.trending) continue;
      const g = groups.get(c.reason) ?? [];
      g.push(c);
      groups.set(c.reason, g);
    }
    // One video per outside channel, and each source of suggestions gets its turn.
    const turns = [...groups.keys()].sort().map((k) => capPerSource(groups.get(k)!.sort(newestFirst), 1));
    extras = capPerSource(roundRobin(turns, wanted * 3), 1).slice(0, wanted);
  }

  // 4. Lay the pages out.
  const out: (FeedEntry & { group: FeedGroup | null })[] = [];
  for (let p = 0; p < pages; p++) {
    for (const c of following.slice(p * perPage, (p + 1) * perPage)) out.push({ id: c.id, reason: c.reason, page: p + 1, group: groupOf.get(c.id) ?? null });
    if (!opts.separateSuggestions) {
      for (const c of extras.slice(p * extraPerPage, (p + 1) * extraPerPage)) out.push({ id: c.id, reason: c.reason, page: p + 1, group: null });
    }
  }
  if (opts.separateSuggestions) for (const c of extras) out.push({ id: c.id, reason: c.reason, page: 0, group: null });
  return out;
}
