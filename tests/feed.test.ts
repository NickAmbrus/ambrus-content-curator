import { describe, expect, it } from "vitest";
import { buildFeed, type FeedOptions } from "@/core/feed";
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
const base: FeedOptions = { hideShorts: true, maxItems: 18, discovery: "off", trending: false };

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

  it("limits how many videos one channel gets", () => {
    const flood = Array.from({ length: 10 }, () => video({ sourceId: "loud" }));
    const quiet = video({ sourceId: "quiet", hoursAgo: 500 });
    const out = buildFeed([...flood, quiet], base);
    expect(out.filter((e) => flood.some((f) => f.id === e.id))).toHaveLength(3);
    expect(out.map((e) => e.id)).toContain(quiet.id);
  });

  it("adds no suggestions when discovery is off", () => {
    const f = video();
    const s = video({ reason: "similar" });
    const t = video({ reason: "topic:science" });
    const tr = video({ reason: "trending" });
    expect(buildFeed([f, s, t, tr], base).map((e) => e.reason)).toEqual(["following"]);
  });

  it("keeps suggestions within the chosen share", () => {
    const following = Array.from({ length: 30 }, () => video());
    const extras = Array.from({ length: 30 }, (_, i) => video({ reason: i % 2 ? "similar" : "topic:science" }));
    const low = buildFeed([...following, ...extras], { ...base, maxItems: 20, discovery: "low" });
    const medium = buildFeed([...following, ...extras], { ...base, maxItems: 20, discovery: "medium" });
    const count = (out: typeof low) => out.filter((e) => e.reason !== "following").length;
    expect(low).toHaveLength(20);
    expect(count(low)).toBe(3);
    expect(count(medium)).toBe(6);
  });

  it("never lets suggestions outnumber followed videos on a quiet day", () => {
    const f = video();
    const extras = Array.from({ length: 30 }, () => video({ reason: "similar" }));
    const out = buildFeed([f, ...extras], { ...base, maxItems: 20, discovery: "medium", trending: true });
    expect(out.filter((e) => e.reason !== "following")).toHaveLength(1);
    expect(out).toHaveLength(2);
    expect(out[0].reason).toBe("following");
  });

  it("builds no digest from suggestions alone", () => {
    const extras = Array.from({ length: 30 }, () => video({ reason: "similar" }));
    const trending = Array.from({ length: 5 }, () => video({ reason: "trending" }));
    expect(buildFeed([...extras, ...trending], { ...base, discovery: "medium", trending: true })).toEqual([]);
  });

  it("includes trending only when switched on", () => {
    const f = Array.from({ length: 10 }, () => video());
    const tr = Array.from({ length: 10 }, () => video({ reason: "trending" }));
    expect(buildFeed([...f, ...tr], { ...base, maxItems: 10 }).some((e) => e.reason === "trending")).toBe(false);
    const on = buildFeed([...f, ...tr], { ...base, maxItems: 10, trending: true });
    expect(on.filter((e) => e.reason === "trending")).toHaveLength(1);
  });

  it("treats a video as followed when it is both followed and suggested", () => {
    const f = video();
    const dup: Candidate = { ...f, reason: "topic:science" };
    const out = buildFeed([dup, f], { ...base, discovery: "medium" });
    expect(out).toEqual([{ id: f.id, reason: "following" }]);
  });

  it("spreads suggestions between followed videos", () => {
    const following = Array.from({ length: 12 }, () => video());
    const extras = Array.from({ length: 5 }, () => video({ reason: "similar" }));
    const out = buildFeed([...following, ...extras], { ...base, maxItems: 12, discovery: "low" });
    expect(out[0].reason).toBe("following");
    const positions = out.map((e, i) => (e.reason === "following" ? -1 : i)).filter((i) => i >= 0);
    expect(positions.length).toBe(2);
    expect(positions[1] - positions[0]).toBeGreaterThan(1);
  });
});

describe("buildFeed with a feed goal", () => {
  const opts = (mode: FeedOptions["mode"], over: Partial<FeedOptions> = {}): FeedOptions => ({ ...base, mode, ...over });

  it("Teach me keeps long videos only and puts education first", () => {
    const vlog = video({ hoursAgo: 1, durationSeconds: 900, categoryId: 22 });
    const lesson = video({ hoursAgo: 5, durationSeconds: 1200, categoryId: 27 });
    const brief = video({ hoursAgo: 2, durationSeconds: 300, categoryId: 27 });
    const unknown = video({ hoursAgo: 3, durationSeconds: null, categoryId: 27 });
    expect(buildFeed([vlog, lesson, brief, unknown], opts("learn")).map((e) => e.id)).toEqual([lesson.id, vlog.id]);
  });

  it("Teach me only accepts suggestions from its own categories", () => {
    const mine = video({ durationSeconds: 900, categoryId: 27 });
    const science = video({ reason: "similar", durationSeconds: 900, categoryId: 28 });
    const comedy = video({ reason: "similar", durationSeconds: 900, categoryId: 23 });
    const ids = buildFeed([mine, science, comedy], opts("learn", { discovery: "medium" })).map((e) => e.id);
    expect(ids).toContain(science.id);
    expect(ids).not.toContain(comedy.id);
  });

  it("Keep me company wants 20 minutes or more and no suggestions", () => {
    const podcast = video({ durationSeconds: 3600 });
    const clip = video({ durationSeconds: 600 });
    const suggested = video({ reason: "similar", durationSeconds: 3600 });
    expect(buildFeed([podcast, clip, suggested], opts("company", { discovery: "medium" })).map((e) => e.id)).toEqual([podcast.id]);
  });

  it("Quick scroll shows Shorts only, even when Shorts are hidden elsewhere", () => {
    const short = video({ isShort: true, durationSeconds: 40 });
    const long = video({ durationSeconds: 900 });
    const suggestedShort = video({ reason: "similar", isShort: true, durationSeconds: 30 });
    const ids = buildFeed([short, long, suggestedShort], opts("scroll", { hideShorts: true, discovery: "medium" })).map((e) => e.id);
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
