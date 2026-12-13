import { MODE_RULES, type FeedMode } from "./modes";
import { treatAsShort } from "./shorts";
import type { Candidate, DiscoveryLevel, FeedEntry } from "./types";

export interface FeedOptions {
  hideShorts: boolean;
  /** Hard cap on the size of one digest. */
  maxItems: number;
  /** How much of a digest may come from outside the followed channels. */
  discovery: DiscoveryLevel;
  trending: boolean;
  /** Item ids this person already received in earlier digests. */
  alreadyDelivered?: ReadonlySet<string>;
  /** At most this many videos from one channel per digest. */
  perSourceCap?: number;
  /** What the feed is for. Defaults to everything new. */
  mode?: FeedMode;
}

const DISCOVERY_SHARE: Record<DiscoveryLevel, number> = { off: 0, low: 0.15, medium: 0.3 };
const TRENDING_SHARE = 0.1;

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
 * followed channels come newest first, and the optional extras are spread
 * evenly between them. A feed goal (see modes.ts) narrows what goes in by
 * length and kind, and may put some YouTube categories first.
 *
 * The result is a frozen, ordered list. Paging happens later on that list, so
 * a digest never changes or grows after it has been delivered.
 */
export function buildFeed(candidates: readonly Candidate[], opts: FeedOptions): FeedEntry[] {
  const maxItems = Math.max(0, Math.floor(opts.maxItems));
  if (maxItems === 0) return [];
  const delivered = opts.alreadyDelivered ?? new Set<string>();
  const perSource = opts.perSourceCap ?? 3;
  const rule = MODE_RULES[opts.mode ?? "all"];
  const preferred = new Set(rule.prefer ?? []);
  const isPreferred = (c: Candidate) => c.categoryId != null && preferred.has(c.categoryId);

  // 1. Drop what must never be shown, and what the chosen goal leaves out.
  const usable = candidates.filter((c) => {
    if (delivered.has(c.id) || c.isLive || c.embeddable === false) return false;
    const short = treatAsShort(c);
    if (rule.shorts === "only") return short;
    if (short && (rule.shorts === "never" || opts.hideShorts)) return false;
    if (rule.minSeconds != null && (c.durationSeconds == null || c.durationSeconds < rule.minSeconds)) return false;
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
    preferred.size > 0 && isPreferred(a) !== isPreferred(b) ? (isPreferred(a) ? -1 : 1) : newestFirst(a, b);
  const following = capPerSource(unique.filter((c) => c.reason === "following").sort(byGoal), perSource);

  // 3. Extras, only as much as the person asked for.
  const extrasAllowed = rule.suggestions === "as-set";
  const discoveryBudget =
    !extrasAllowed || opts.discovery === "off" ? 0 : Math.max(1, Math.round(maxItems * DISCOVERY_SHARE[opts.discovery]));
  const trendingBudget = extrasAllowed && opts.trending ? Math.max(1, Math.round(maxItems * TRENDING_SHARE)) : 0;

  const followedSources = new Set(following.map((c) => c.sourceId));
  // With a goal that names categories, a suggestion must belong to one of them.
  const extraPool = unique.filter(
    (c) => c.reason !== "following" && !followedSources.has(c.sourceId) && (preferred.size === 0 || isPreferred(c)),
  );

  const groups = new Map<string, Candidate[]>();
  for (const c of extraPool) {
    if (c.reason === "trending") continue;
    const g = groups.get(c.reason) ?? [];
    g.push(c);
    groups.set(c.reason, g);
  }
  const discoveryGroups = [...groups.keys()].sort().map((k) => capPerSource(groups.get(k)!.sort(newestFirst), 1));
  const discovery = discoveryBudget > 0 ? capPerSource(roundRobin(discoveryGroups, discoveryBudget * 2), 1).slice(0, discoveryBudget) : [];

  const used = new Set(discovery.map((c) => c.id));
  const usedSources = new Set(discovery.map((c) => c.sourceId));
  const trending =
    trendingBudget > 0
      ? capPerSource(
          extraPool.filter((c) => c.reason === "trending" && !used.has(c.id) && !usedSources.has(c.sourceId)).sort(newestFirst),
          1,
        ).slice(0, trendingBudget)
      : [];

  // Suggestions accompany your channels and never outnumber them. On a day
  // with nothing new from the channels you follow there is no digest at all.
  const extras = [...discovery, ...trending].slice(0, following.length);
  const main = following.slice(0, Math.max(0, maxItems - extras.length));

  // 4. Spread the extras evenly between the followed videos.
  const out: FeedEntry[] = [];
  const gap = Math.max(1, Math.ceil(main.length / (extras.length + 1)));
  let e = 0;
  main.forEach((c, i) => {
    out.push({ id: c.id, reason: c.reason });
    if ((i + 1) % gap === 0 && e < extras.length && i < main.length - 1) {
      out.push({ id: extras[e].id, reason: extras[e].reason });
      e++;
    }
  });
  for (; e < extras.length; e++) out.push({ id: extras[e].id, reason: extras[e].reason });

  return out.slice(0, maxItems);
}
