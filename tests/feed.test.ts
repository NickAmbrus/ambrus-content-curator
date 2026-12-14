import { describe, expect, it } from "vitest";
import { buildFeed, explainFeed, type FeedOptions } from "@/core/feed";
import { autoChannelKind, channelKind, topicNames } from "@/core/tuning";
import { MODE_RULES, customRule, describeCustomGoal, goalChoices, parseCustomGoal, resolveRule } from "@/core/modes";
import type { Candidate, Reason } from "@/core/types";

let n = 0;
function video(over: Partial<Candidate> & { hoursAgo?: number } = {}): Candidate {
  n++;
  const { hoursAgo = n, ...rest } = over;
  return {
    id: `v${n}`,
    sourceId: `s${n}`,
    publishedAt: new Date(Date.UTC(2026, 11, 12, 12) - hoursAgo * 3600_000).toISOString(),
    durationSeconds: 600,
    isShort: false,
    rssShort: false,
    isLive: false,
    embeddable: true,
    reason: "following" as Reason,
    ...rest,
  };
}
/** The moment the test digests are built: every video's age counts back from here. */
const now = new Date(Date.UTC(2026, 11, 12, 12));
const base: FeedOptions = { hideShorts: true, maxItems: 18, followedPerPage: 6, suggestedPerPage: 0, trending: false };

describe("buildFeed", () => {
  it("orders followed channels newest first", () => {
    const a = video({ hoursAgo: 5 });
    const b = video({ hoursAgo: 1 });
    const c = video({ hoursAgo: 3 });
    expect(buildFeed([a, b, c], base).map((e) => e.id)).toEqual([b.id, c.id, a.id]);
  });

  it("is deterministic regardless of input order", () => {
    const items = Array.from({ length: 10 }, () => video());
    const one = buildFeed(items, base);
    const two = buildFeed([...items].reverse(), base);
    expect(two).toEqual(one);
  });

  it("never exceeds maxItems", () => {
    const items = Array.from({ length: 40 }, () => video());
    expect(buildFeed(items, { ...base, maxItems: 7 })).toHaveLength(7);
    expect(buildFeed(items, { ...base, maxItems: 0 })).toHaveLength(0);
    expect(buildFeed(items, { ...base, maxItems: null })).toHaveLength(40);
  });

  it("hides Shorts when asked, using the final verdict or the feed hint", () => {
    const normal = video();
    const short = video({ isShort: true });
    const hinted = video({ isShort: null, rssShort: true });
    const unknown = video({ isShort: null, rssShort: false });
    const overruled = video({ isShort: false, rssShort: true });
    const ids = buildFeed([normal, short, hinted, unknown, overruled], base).map((e) => e.id);
    expect(ids).toContain(normal.id);
    expect(ids).toContain(unknown.id);
    expect(ids).toContain(overruled.id);
    expect(ids).not.toContain(short.id);
    expect(ids).not.toContain(hinted.id);
  });

  it("keeps Shorts when the filter is off", () => {
    const short = video({ isShort: true });
    expect(buildFeed([short], { ...base, hideShorts: false })).toHaveLength(1);
  });

  it("drops live streams, videos that cannot be embedded and anything already delivered", () => {
    const live = video({ isLive: true });
    const blocked = video({ embeddable: false });
    const seen = video();
    const fresh = video();
    const out = buildFeed([live, blocked, seen, fresh], { ...base, alreadyDelivered: new Set([seen.id]) });
    expect(out.map((e) => e.id)).toEqual([fresh.id]);
  });

  it("gives a channel three videos of the period first and eight in all", () => {
    const flood = Array.from({ length: 10 }, (_, i) => video({ sourceId: "loud", hoursAgo: i + 1 }));
    const quiet = video({ sourceId: "quiet", hoursAgo: 500 });
    const out = buildFeed([...flood, quiet], { ...base, now }).map((e) => e.id);
    expect(out.filter((id) => flood.some((f) => f.id === id))).toHaveLength(8);
    // The quiet channel is not pushed behind the loud one's fourth video.
    expect(out.indexOf(quiet.id)).toBe(3);
  });

  it("orders by upload time in three groups: this period, the days before, earlier", () => {
    const old = video({ hoursAgo: 300 });
    const today = video({ hoursAgo: 5 });
    const yesterday = video({ hoursAgo: 40 });
    const lastWeek = video({ hoursAgo: 150 });
    const out = explainFeed([old, lastWeek, yesterday, today], { ...base, now });
    expect(out.map((e) => e.id)).toEqual([today.id, yesterday.id, lastWeek.id, old.id]);
    expect(out.map((e) => e.group)).toEqual(["period", "recent", "earlier", "earlier"]);
  });

  it("makes the period a week for a weekly digest", () => {
    const fiveDays = video({ hoursAgo: 120 });
    const tenDays = video({ hoursAgo: 240 });
    const out = explainFeed([tenDays, fiveDays], { ...base, now, periodDays: 7 });
    expect(out.map((e) => e.group)).toEqual(["period", "recent"]);
  });

  it("starts the days before with the channels the reader opens most", () => {
    const newest = video({ sourceId: "never", hoursAgo: 30 });
    const some = video({ sourceId: "some", hoursAgo: 40, channelOpens: 1 });
    const mostA = video({ sourceId: "most", hoursAgo: 50, channelOpens: 5 });
    const mostB = video({ sourceId: "most", hoursAgo: 60, channelOpens: 5 });
    const out = explainFeed([newest, some, mostB, mostA], { ...base, now });
    expect(out.every((e) => e.group === "recent")).toBe(true);
    // The channels still take turns: the second video of the favourite comes after the first of every channel.
    expect(out.map((e) => e.id)).toEqual([mostA.id, some.id, newest.id, mostB.id]);
  });

  it("keeps uploads of this period newest first, whatever the reader opens", () => {
    const fresh = video({ sourceId: "never", hoursAgo: 2 });
    const liked = video({ sourceId: "most", hoursAgo: 6, channelOpens: 9 });
    const out = explainFeed([liked, fresh], { ...base, now });
    expect(out.map((e) => e.id)).toEqual([fresh.id, liked.id]);
    expect(out.map((e) => e.group)).toEqual(["period", "period"]);
  });

  it("puts a video that was shown and not opened after the new ones, even from a favourite channel", () => {
    const shownLiked = video({ sourceId: "most", hoursAgo: 35, channelOpens: 9, seen: "shown" });
    const fresh = video({ sourceId: "never", hoursAgo: 45, seen: "earlier" });
    const out = buildFeed([shownLiked, fresh], { ...base, now });
    expect(out.map((e) => e.id)).toEqual([fresh.id, shownLiked.id]);
  });

  it("lets the channels take turns inside a group", () => {
    const a1 = video({ sourceId: "a", hoursAgo: 1 });
    const a2 = video({ sourceId: "a", hoursAgo: 2 });
    const a3 = video({ sourceId: "a", hoursAgo: 3 });
    const b1 = video({ sourceId: "b", hoursAgo: 4 });
    const c1 = video({ sourceId: "c", hoursAgo: 5 });
    expect(buildFeed([a1, a2, a3, b1, c1], { ...base, now }).map((e) => e.id)).toEqual([a1.id, b1.id, c1.id, a2.id, a3.id]);
  });

  it("keeps uploads of the period on top, the ones never shown first", () => {
    const fresh = video({ hoursAgo: 2, seen: "new" });
    const earlier = video({ hoursAgo: 300, seen: "earlier" });
    const shown = video({ hoursAgo: 1, seen: "shown" });
    const out = buildFeed([shown, earlier, fresh], { ...base, now }).map((e) => e.id);
    expect(out).toEqual([fresh.id, shown.id, earlier.id]);
  });

  it("leaves out videos older than the oldest group", () => {
    const ancient = video({ hoursAgo: 24 * 60 });
    const fresh = video({ hoursAgo: 2 });
    expect(buildFeed([ancient, fresh], { ...base, now }).map((e) => e.id)).toEqual([fresh.id]);
  });

  it("stops filling at the target and respects the reader's own limit", () => {
    const many = Array.from({ length: 150 }, (_, i) => video({ seen: "earlier", hoursAgo: 100 + i }));
    const one = video({ hoursAgo: 0, seen: "new" });
    expect(buildFeed([...many, one], { ...base, maxItems: null })).toHaveLength(100);
    expect(buildFeed([...many, one], { ...base, maxItems: null, fillTarget: 20 })).toHaveLength(20);
    expect(buildFeed([...many, one], { ...base, maxItems: 7 })).toHaveLength(7);
  });

  it("builds no digest when everything was shown before", () => {
    expect(buildFeed([video({ seen: "shown" }), video({ seen: "shown" })], base)).toEqual([]);
    expect(buildFeed([video({ seen: "shown" }), video({ seen: "earlier" })], base)).toHaveLength(2);
  });

  it("adds no suggestions when discovery is off", () => {
    const f = video();
    const s = video({ reason: "similar" });
    const t = video({ reason: "topic:science" });
    const tr = video({ reason: "trending" });
    expect(buildFeed([f, s, t, tr], base).map((e) => e.reason)).toEqual(["following"]);
  });

  it("puts a fixed number of suggestions after the followed videos on every page", () => {
    const following = Array.from({ length: 8 }, () => video());
    const extras = Array.from({ length: 10 }, (_, i) => video({ reason: i % 2 ? "similar" : "topic:science" }));
    const out = buildFeed([...following, ...extras], { ...base, followedPerPage: 4, suggestedPerPage: 1 });
    expect(out.map((e) => `${e.page}${e.reason === "following" ? "f" : "s"}`)).toEqual(["1f", "1f", "1f", "1f", "1s", "2f", "2f", "2f", "2f", "2s"]);
  });

  it("gives a single followed video its suggestions too", () => {
    const f = video();
    const extras = Array.from({ length: 30 }, () => video({ reason: "similar" }));
    const out = buildFeed([f, ...extras], { ...base, followedPerPage: 4, suggestedPerPage: 2 });
    expect(out.map((e) => e.reason)).toEqual(["following", "similar", "similar"]);
    expect(out.every((e) => e.page === 1)).toBe(true);
  });

  it("leaves later pages without suggestions when they run out", () => {
    const following = Array.from({ length: 9 }, () => video());
    const one = video({ reason: "similar" });
    const out = buildFeed([...following, one], { ...base, followedPerPage: 4, suggestedPerPage: 1 });
    expect(out.filter((e) => e.page === 1)).toHaveLength(5);
    expect(out.filter((e) => e.page === 2)).toHaveLength(4);
    expect(out.filter((e) => e.page === 3)).toHaveLength(1);
  });

  it("takes one suggestion per outside channel", () => {
    const following = Array.from({ length: 8 }, () => video());
    const sameChannel = Array.from({ length: 5 }, () => video({ reason: "similar", sourceId: "outside" }));
    const out = buildFeed([...following, ...sameChannel], { ...base, followedPerPage: 4, suggestedPerPage: 1 });
    expect(out.filter((e) => e.reason !== "following")).toHaveLength(1);
  });

  it("puts suggestions in their own list when asked, twelve at most", () => {
    const following = Array.from({ length: 40 }, () => video());
    const extras = Array.from({ length: 40 }, () => video({ reason: "similar" }));
    const out = buildFeed([...following, ...extras], { ...base, maxItems: null, followedPerPage: 4, suggestedPerPage: 2, separateSuggestions: true });
    const own = out.filter((e) => e.page === 0);
    expect(own).toHaveLength(12);
    expect(own.every((e) => e.reason === "similar")).toBe(true);
    expect(out.filter((e) => e.page > 0).every((e) => e.reason === "following")).toBe(true);
    expect(out.slice(-12)).toEqual(own);
  });

  it("builds no digest from suggestions alone", () => {
    const extras = Array.from({ length: 30 }, () => video({ reason: "similar" }));
    const trending = Array.from({ length: 5 }, () => video({ reason: "trending" }));
    expect(buildFeed([...extras, ...trending], { ...base, suggestedPerPage: 2, trending: true })).toEqual([]);
  });

  it("includes trending only when switched on", () => {
    const f = Array.from({ length: 4 }, () => video());
    const tr = Array.from({ length: 10 }, () => video({ reason: "trending" }));
    expect(buildFeed([...f, ...tr], { ...base, suggestedPerPage: 1 }).some((e) => e.reason === "trending")).toBe(false);
    const on = buildFeed([...f, ...tr], { ...base, suggestedPerPage: 1, trending: true });
    expect(on.filter((e) => e.reason === "trending")).toHaveLength(1);
  });

  it("treats a video as followed when it is both followed and suggested", () => {
    const f = video();
    const dup: Candidate = { ...f, reason: "topic:science" };
    const out = buildFeed([dup, f], { ...base, suggestedPerPage: 2 });
    expect(out).toEqual([{ id: f.id, reason: "following", page: 1 }]);
  });
});

describe("buildFeed with a feed goal", () => {
  const opts = (mode: keyof typeof MODE_RULES, over: Partial<FeedOptions> = {}): FeedOptions => ({ ...base, rule: MODE_RULES[mode], ...over });

  it("Teach me keeps long videos from learning channels only", () => {
    const show = video({ hoursAgo: 1, durationSeconds: 900, channelKind: "entertain" });
    const lesson = video({ hoursAgo: 5, durationSeconds: 1200, channelKind: "learn" });
    const mixed = video({ hoursAgo: 6, durationSeconds: 1200, channelKind: "both" });
    const brief = video({ hoursAgo: 2, durationSeconds: 300, channelKind: "learn" });
    const unknown = video({ hoursAgo: 3, durationSeconds: null, channelKind: "learn" });
    expect(buildFeed([show, lesson, mixed, brief, unknown], opts("learn")).map((e) => e.id)).toEqual([lesson.id, mixed.id]);
  });

  it("Entertain me leaves learning channels out, whatever category their videos carry", () => {
    const business = video({ hoursAgo: 1, durationSeconds: 900, channelKind: "learn", categoryId: 24 });
    const cars = video({ hoursAgo: 2, durationSeconds: 900, channelKind: "entertain", categoryId: 2 });
    expect(buildFeed([business, cars], opts("entertain")).map((e) => e.id)).toEqual([cars.id]);
  });

  it("Teach me only accepts suggestions from its own categories", () => {
    const mine = video({ durationSeconds: 900, categoryId: 27 });
    const science = video({ reason: "similar", durationSeconds: 900, categoryId: 28 });
    const comedy = video({ reason: "similar", durationSeconds: 900, categoryId: 23 });
    const ids = buildFeed([mine, science, comedy], opts("learn", { suggestedPerPage: 2 })).map((e) => e.id);
    expect(ids).toContain(science.id);
    expect(ids).not.toContain(comedy.id);
  });

  it("Keep me company wants 10 minutes or more, with no upper limit and no suggestions", () => {
    const podcast = video({ durationSeconds: 3 * 3600 });
    const clip = video({ durationSeconds: 590 });
    const suggested = video({ reason: "similar", durationSeconds: 3600 });
    const talk = video({ durationSeconds: 600 });
    expect(buildFeed([podcast, clip, suggested, talk], opts("company", { suggestedPerPage: 2 })).map((e) => e.id)).toEqual([podcast.id, talk.id]);
  });

  it("Quick scroll shows Shorts only, even when Shorts are hidden elsewhere", () => {
    const short = video({ isShort: true, durationSeconds: 40 });
    const long = video({ durationSeconds: 900 });
    const suggestedShort = video({ reason: "similar", isShort: true, durationSeconds: 30 });
    const ids = buildFeed([short, long, suggestedShort], opts("scroll", { hideShorts: true, suggestedPerPage: 2 })).map((e) => e.id);
    expect(ids).toEqual([short.id]);
  });

  it("Entertain me never includes Shorts, whatever the Shorts switch says", () => {
    const short = video({ isShort: true, durationSeconds: 170 });
    const film = video({ durationSeconds: 400, categoryId: 1 });
    expect(buildFeed([short, film], opts("entertain", { hideShorts: false })).map((e) => e.id)).toEqual([film.id]);
  });

  it("Everything new behaves exactly as before", () => {
    const items = Array.from({ length: 6 }, () => video());
    expect(buildFeed(items, opts("all"))).toEqual(buildFeed(items, base));
  });
});

describe("goals the reader writes", () => {
  const goal = parseCustomGoal({ name: "  Deep  work ", minMinutes: "30", maxMinutes: 10, shorts: "never", firstWords: "Focus, study", skipWords: ["Reaction"], suggestions: "on" })!;

  it("cleans up what was typed", () => {
    expect(goal).toEqual({ name: "Deep work", minMinutes: 10, maxMinutes: 30, shorts: "never", firstWords: ["focus", "study"], skipWords: ["reaction"], suggestions: true });
    expect(parseCustomGoal({ name: " " })).toBeNull();
    expect(parseCustomGoal(null)).toBeNull();
  });

  it("states the whole rule in words", () => {
    expect(describeCustomGoal(goal)).toBe('Videos of 10 to 30 minutes. No Shorts. First: titles with "focus", "study". Left out: titles with "reaction". With suggestions.');
  });

  it("filters by length and words, and puts matching titles first", () => {
    const rule = customRule(goal);
    const plain = video({ hoursAgo: 1, durationSeconds: 900, title: "A walk" });
    const match = video({ hoursAgo: 9, durationSeconds: 900, title: "How I STUDY" });
    const skipped = video({ hoursAgo: 2, durationSeconds: 900, title: "Reaction to a study" });
    const long = video({ hoursAgo: 3, durationSeconds: 4000, title: "Focus for hours" });
    const brief = video({ hoursAgo: 4, durationSeconds: 120, title: "Focus" });
    expect(buildFeed([plain, match, skipped, long, brief], { ...base, rule }).map((e) => e.id)).toEqual([match.id, plain.id]);
  });

  it("falls back to everything new when a custom goal was never written", () => {
    expect(resolveRule("custom2", { custom1: goal })).toBe(MODE_RULES.all);
    expect(resolveRule("custom1", { custom1: goal }).label).toBe("Deep work");
    expect(resolveRule("nonsense", {})).toBe(MODE_RULES.all);
  });

  it("lists every goal, with unwritten custom ones marked", () => {
    const list = goalChoices({ custom1: goal }, ["scroll"]);
    expect(list.map((g) => g.mode)).toEqual(["all", "learn", "entertain", "company", "scroll", "custom1", "custom2"]);
    expect(list.find((g) => g.mode === "custom1")).toMatchObject({ label: "Deep work", ready: true });
    expect(list.find((g) => g.mode === "custom2")).toMatchObject({ label: "Custom 2", ready: false });
    expect(list.find((g) => g.mode === "scroll")?.hidden).toBe(true);
  });
});

describe("the kind of a channel", () => {
  it("reads YouTube's topics first", () => {
    expect(autoChannelKind(["Knowledge", "Lifestyle_(sociology)"], 24)).toBe("learn");
    expect(autoChannelKind(["Lifestyle_(sociology)", "Vehicle"], null)).toBe("entertain");
    expect(autoChannelKind(["Entertainment", "Hip_hop_music"], null)).toBe("entertain");
    expect(autoChannelKind(["Entertainment", "Society"], null)).toBe("both");
  });
  it("falls back to the category most videos carry, then to both", () => {
    expect(autoChannelKind(["Lifestyle_(sociology)"], 20)).toBe("entertain");
    expect(autoChannelKind(null, 27)).toBe("learn");
    expect(autoChannelKind([], 22)).toBe("both");
    expect(autoChannelKind(undefined, undefined)).toBe("both");
  });
  it("lets the reader's own choice win", () => {
    expect(channelKind({ chosen: "entertain", topics: ["Knowledge"], mainCategory: 27 })).toBe("entertain");
    expect(channelKind({ chosen: "nonsense", topics: ["Knowledge"] })).toBe("learn");
    expect(channelKind({ chosen: null, topics: null, mainCategory: null })).toBe("both");
  });
  it("shortens YouTube's topic addresses to their names", () => {
    expect(topicNames(["https://en.wikipedia.org/wiki/Lifestyle_(sociology)", "https://en.wikipedia.org/wiki/Hip_hop_music", 5])).toEqual(["Lifestyle_(sociology)", "Hip_hop_music"]);
    expect(topicNames(null)).toEqual([]);
  });
});
