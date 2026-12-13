import { assertEquals } from "jsr:@std/assert@1";
import { normalizeQuery, searchIds, shapeResults } from "./search.ts";

const hit = (id: string, title = "T", live = "none") => ({ id: { videoId: id }, snippet: { title, channelTitle: "Ch", publishedAt: "2026-12-01T00:00:00Z", liveBroadcastContent: live } });
const video = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  snippet: { title: `Full ${id}`, channelTitle: "Channel", publishedAt: "2026-12-01T00:00:00Z", description: "About it", liveBroadcastContent: "none" },
  contentDetails: { duration: "PT12M5S" },
  status: { embeddable: true },
  player: { embedWidth: "480", embedHeight: "270" },
  ...over,
});

Deno.test("normalizeQuery lowers, trims and collapses spaces", () => {
  assertEquals(normalizeQuery("  Alex   HORMOZI \n offers "), "alex hormozi offers");
  assertEquals(normalizeQuery(null), "");
  assertEquals(normalizeQuery("x".repeat(200)).length, 80);
});

Deno.test("searchIds keeps YouTube's order and drops repeats and bad ids", () => {
  assertEquals(searchIds({ items: [hit("aaaaaaaaaaa"), hit("bad"), hit("bbbbbbbbbbb"), hit("aaaaaaaaaaa")] }), ["aaaaaaaaaaa", "bbbbbbbbbbb"]);
});

Deno.test("shapeResults joins details and leaves out live and blocked videos", () => {
  const search = { items: [hit("aaaaaaaaaaa"), hit("bbbbbbbbbbb"), hit("ccccccccccc"), hit("ddddddddddd")] };
  const videos = {
    items: [
      video("aaaaaaaaaaa"),
      video("bbbbbbbbbbb", { status: { embeddable: false } }),
      video("ccccccccccc", { snippet: { title: "Live", liveBroadcastContent: "live" } }),
    ],
  };
  const out = shapeResults(search, videos);
  assertEquals(out.map((r) => r.id), ["aaaaaaaaaaa"]);
  assertEquals(out[0].title, "Full aaaaaaaaaaa");
  assertEquals(out[0].duration, 725);
  assertEquals(out[0].isShort, false);
  assertEquals(out[0].description, "About it");
});

Deno.test("shapeResults works from the search answer alone and decodes titles", () => {
  const out = shapeResults({ items: [hit("aaaaaaaaaaa", "Tom &amp; Jerry&#39;s"), hit("bbbbbbbbbbb", "Now", "live")] }, null);
  assertEquals(out.length, 1);
  assertEquals(out[0].title, "Tom & Jerry's");
  assertEquals(out[0].duration, null);
});
