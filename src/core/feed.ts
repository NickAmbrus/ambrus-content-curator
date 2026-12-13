import { MODE_RULES, type ModeRule } from "./modes";
import { treatAsShort } from "./shorts";
import type { Candidate, FeedEntry } from "./types";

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
  /** At most this many new videos from one channel per digest. */
  perSourceCap?: number;
  /** With earlier videos filling the digest: at most this many videos from one channel in all. */
  fillPerSourceCap?: number;
  /** With earlier videos filling the digest: stop filling at this many videos from followed channels. */
  fillTarget?: number;
  /** What the feed is for. Defaults to everything new. */
  rule?: ModeRule;
}

/** A digest never holds more followed videos than this, whatever the settings say. */
export const HARD_MAX_FOLLOWED = 200;
/** Filling with earlier videos stops here unless the reader set a limit of their own. */
export const FILL_TARGET = 100;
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

/**
 * Build one digest. There is no ranking by popularity or predicted interest:
 * followed channels come newest first, and suggestions are taken in turn from
 * each source of suggestions. A feed goal (see modes.ts) narrows what goes in
 * by length and kind, and may put some videos first.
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
  const perPage = Math.max(1, Math.floor(opts.followedPerPage));
  const extraPerPage = Math.max(0, Math.floor(opts.suggestedPerPage));
  const maxFollowed = Math.min(HARD_MAX_FOLLOWED, opts.maxItems == null ? HARD_MAX_FOLLOWED : Math.max(0, Math.floor(opts.maxItems)));
  if (maxFollowed === 0) return [];
  const delivered = opts.alreadyDelivered ?? new Set<string>();
  const perSource = opts.perSourceCap ?? 3;
  const rule = opts.rule ?? MODE_RULES.all;
  const preferred = new Set(rule.prefer ?? []);
  const firstWords = rule.firstWords ?? [];
  const skipWords = rule.skipWords ?? [];
  const titleHas = (c: Candidate, words: readonly string[]) => {
    if (words.length === 0 || !c.title) return false;
    const t = c.title.toLowerCase();
    return words.some((w) => t.includes(w));
  };
  const comesFirst = (c: Candidate) => (c.categoryId != null && preferred.has(c.categoryId)) || titleHas(c, firstWords);
  const ordered = preferred.size > 0 || firstWords.length > 0;

  // 1. Drop what must never be shown, and what the chosen goal leaves out.
  const usable = candidates.filter((c) => {
    if (delivered.has(c.id) || c.isLive || c.embeddable === false) return false;
    if (titleHas(c, skipWords)) return false;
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

  const byGoal = (a: Candidate, b: Candidate) =>
    ordered && comesFirst(a) !== comesFirst(b) ? (comesFirst(a) ? -1 : 1) : newestFirst(a, b);
  // New videos come first, at most `perSource` per channel. After them the digest fills up with
  // what is left: more of the new ones, then earlier videos never shown, then ones shown and not opened.
  const rank = (c: Candidate) => (c.seen === "shown" ? 2 : c.seen === "earlier" ? 1 : 0);
  const followed = unique.filter((c) => c.reason === "following").sort((a, b) => rank(a) - rank(b) || byGoal(a, b));
  // A digest needs at least one video that was never in a digest before.
  if (!followed.some((c) => rank(c) < 2)) return [];
  const fresh = capPerSource(followed.filter((c) => rank(c) === 0), perSource);
  const taken = new Set(fresh.map((c) => c.id));
  const perChannel = new Map<string, number>();
  for (const c of fresh) perChannel.set(c.sourceId, (perChannel.get(c.sourceId) ?? 0) + 1);
  const fillCap = Math.max(perSource, opts.fillPerSourceCap ?? 8);
  const target = Math.max(fresh.length, opts.maxItems == null ? (opts.fillTarget ?? FILL_TARGET) : maxFollowed);
  const fill: Candidate[] = [];
  for (const c of followed) {
    if (fresh.length + fill.length >= target) break;
    if (taken.has(c.id)) continue;
    const n = perChannel.get(c.sourceId) ?? 0;
    if (n >= fillCap) continue;
    perChannel.set(c.sourceId, n + 1);
    fill.push(c);
  }
  const following = [...fresh, ...fill].slice(0, maxFollowed);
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
  const out: FeedEntry[] = [];
  for (let p = 0; p < pages; p++) {
    for (const c of following.slice(p * perPage, (p + 1) * perPage)) out.push({ id: c.id, reason: c.reason, page: p + 1 });
    if (!opts.separateSuggestions) {
      for (const c of extras.slice(p * extraPerPage, (p + 1) * extraPerPage)) out.push({ id: c.id, reason: c.reason, page: p + 1 });
    }
  }
  if (opts.separateSuggestions) for (const c of extras) out.push({ id: c.id, reason: c.reason, page: 0 });
  return out;
}
