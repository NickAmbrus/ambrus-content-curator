import { assertEquals } from "jsr:@std/assert@1";
import { channelAbout, channelListId, isChannelList, listVideos, normalizeQuery, searchIds, shapeChannels, shapeResults, uploadsAsSearch } from "./search.ts";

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

const CH = "UC" + "a".repeat(22);

Deno.test("shapeChannels reads the channels of a mixed answer and skips videos", () => {
  const body = {
    items: [
      hit("aaaaaaaaaaa"),
      { id: { kind: "youtube#channel", channelId: CH }, snippet: { title: "Alex &amp; Co", description: "About us", thumbnails: { medium: { url: "https://yt3.ggpht.com/x" } } } },
      { id: { kind: "youtube#channel", channelId: CH }, snippet: { title: "Again" } },
      { id: { kind: "youtube#channel", channelId: "nope" }, snippet: { title: "Bad id" } },
    ],
  };
  assertEquals(shapeChannels(body), [{ id: CH, title: "Alex & Co", description: "About us", thumbnail: "https://yt3.ggpht.com/x" }]);
  assertEquals(searchIds(body), ["aaaaaaaaaaa"]);
});

Deno.test("channelAbout reads name, handle, picture, about text and subscribers", () => {
  const about = channelAbout({
    id: CH,
    snippet: { title: "Channel", customUrl: "@channel", description: " Hello ", thumbnails: { default: { url: "https://yt3.ggpht.com/d" } } },
    statistics: { subscriberCount: "12300", hiddenSubscriberCount: false },
    contentDetails: { relatedPlaylists: { uploads: "UUxyz" } },
  });
  assertEquals(about, { id: CH, title: "Channel", handle: "@channel", thumbnail: "https://yt3.ggpht.com/d", description: "Hello", subscribers: 12300, uploads: "UUxyz" });
  assertEquals(channelAbout({ id: CH, snippet: { title: "C" }, statistics: { hiddenSubscriberCount: true, subscriberCount: "5" } })?.subscribers, null);
  assertEquals(channelAbout({ id: "nope" }), null);
});

Deno.test("uploadsAsSearch lets a channel's uploads go through shapeResults", () => {
  const uploads = { items: [{ contentDetails: { videoId: "aaaaaaaaaaa", videoPublishedAt: "2026-12-01T00:00:00Z" }, snippet: { title: "From list", videoOwnerChannelTitle: "Owner" } }] };
  const plain = shapeResults(uploadsAsSearch(uploads), null);
  assertEquals(plain.map((r) => [r.id, r.title, r.channel]), [["aaaaaaaaaaa", "From list", "Owner"]]);
  const full = shapeResults(uploadsAsSearch(uploads), { items: [video("aaaaaaaaaaa")] });
  assertEquals(full[0].duration, 725);
});

Deno.test("a channel's long videos, Shorts and live streams each have a list of their own", () => {
  assertEquals(channelListId("UCpdXAY54zKH1NgXsUXiy6Zw", "videos"), "UULFpdXAY54zKH1NgXsUXiy6Zw");
  assertEquals(channelListId("UCpdXAY54zKH1NgXsUXiy6Zw", "shorts"), "UUSHpdXAY54zKH1NgXsUXiy6Zw");
  assertEquals(channelListId("UCpdXAY54zKH1NgXsUXiy6Zw", "live"), "UULVpdXAY54zKH1NgXsUXiy6Zw");
  assertEquals([isChannelList("shorts"), isChannelList("live"), isChannelList("videos"), isChannelList("all"), isChannelList(null)], [true, true, true, false, false]);
});

Deno.test("listVideos marks videos as YouTube sorted them and filters the list of all uploads", () => {
  const r = (id: string, isShort: boolean) => ({ id, title: id, channel: "Ch", publishedAt: "2026-12-01T00:00:00Z", duration: 100, isShort, description: null, chapters: null, channelId: null });
  const mixed = [r("a", true), r("b", false), r("c", true)];
  // From YouTube's own Shorts list: all are Shorts, whatever the length says.
  assertEquals(listVideos(mixed, "shorts", false).map((v) => [v.id, v.isShort]), [["a", true], ["b", true], ["c", true]]);
  assertEquals(listVideos(mixed, "videos", false).map((v) => v.isShort), [false, false, false]);
  // From the list of all uploads: only the fitting ones.
  assertEquals(listVideos(mixed, "videos", true).map((v) => v.id), ["b"]);
  assertEquals(listVideos(mixed, "shorts", true).map((v) => v.id), ["a", "c"]);
});

Deno.test("shapeResults carries the channel id of every video, from a search and from an uploads list", () => {
  const CH2 = "UCQ4FNww3XoNgqIlkBqEAVCg";
  const fromSearch = shapeResults({ items: [{ id: { videoId: "aaaaaaaaaaa" }, snippet: { title: "T", channelTitle: "Ch", channelId: CH2, liveBroadcastContent: "none" } }, hit("bbbbbbbbbbb")] }, null);
  assertEquals(fromSearch.map((r) => r.channelId), [CH2, null]);
  const uploads = uploadsAsSearch({ items: [{ snippet: { title: "U", videoOwnerChannelId: CH2 }, contentDetails: { videoId: "ccccccccccc" } }] });
  assertEquals(shapeResults(uploads, null)[0].channelId, CH2);
});
