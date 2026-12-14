import { describe, expect, it } from "vitest";
import { backLabel, backPath, channelPageHref, normalizeQuery, searchPage, youtubeSearchUrl, type SearchResult } from "@/core/search";

const video = (n: number, isShort = false): SearchResult => ({
  id: `v${String(n).padStart(10, "0")}`,
  title: `Video ${n}`,
  channel: "Channel",
  publishedAt: "2026-12-01T00:00:00Z",
  duration: 600,
  isShort,
  description: null,
  chapters: null,
});

describe("the way from a video to its channel", () => {
  const id = "UCQ4FNww3XoNgqIlkBqEAVCg";
  it("leads to the channel's page in the app and names the page to return to", () => {
    expect(channelPageHref(id, "/f/abc/3")).toBe(`/c/${id}?b=%2Ff%2Fabc%2F3`);
    expect(channelPageHref(id)).toBe(`/c/${id}`);
  });
  it("gives no link without a channel id", () => {
    expect(channelPageHref(null, "/f/abc/3")).toBeUndefined();
    expect(channelPageHref("not-a-channel")).toBeUndefined();
  });
  it("only returns to a digest, a video or a playlist of the app", () => {
    expect(backPath("/f/abc/3")).toBe("/f/abc/3");
    expect(backPath("/y/abcdefghijk?q=a%20b&p=2")).toBe("/y/abcdefghijk?q=a%20b&p=2");
    expect(backPath("https://example.com/f/x")).toBeNull();
    expect(backPath("//example.com")).toBeNull();
    expect(backPath("/settings")).toBeNull();
    expect(backPath(undefined)).toBeNull();
  });
  it("names the Back button after the page it returns to", () => {
    expect(backLabel("/f/abc?p=2")).toBe("Back to your digest");
    expect(backLabel("/f/abc/3")).toBe("Back to the video");
    expect(backLabel("/playlists/abc")).toBe("Back to the playlist");
    expect(backLabel("/playlists/abc/abcdefghijk")).toBe("Back to the video");
  });
});

describe("search", () => {
  it("stores a search in one form", () => {
    expect(normalizeQuery("  Alex   HORMOZI ")).toBe("alex hormozi");
    expect(normalizeQuery(undefined)).toBe("");
  });

  it("shows the top 12 on two pages of 6", () => {
    const results = Array.from({ length: 25 }, (_, i) => video(i));
    const one = searchPage(results, false, 1);
    expect(one).toMatchObject({ page: 1, pageCount: 2, total: 12 });
    expect(one.items.map((r) => r.title)).toEqual(["Video 0", "Video 1", "Video 2", "Video 3", "Video 4", "Video 5"]);
    const two = searchPage(results, false, 2);
    expect(two.items[0].title).toBe("Video 6");
    expect(two.items).toHaveLength(6);
    expect(searchPage(results, false, 9).page).toBe(2);
    expect(searchPage(results, false, Number.NaN).page).toBe(1);
  });

  it("leaves Shorts out for people who hide them and fills up from further down", () => {
    const results = Array.from({ length: 25 }, (_, i) => video(i, i % 2 === 0));
    const page = searchPage(results, true, 1);
    expect(page.total).toBe(12);
    expect(page.items[0].title).toBe("Video 1");
    expect(searchPage(results, false, 1).items[0].title).toBe("Video 0");
  });

  it("has one page when there is little", () => {
    expect(searchPage([video(1), video(2)], false, 2)).toMatchObject({ page: 1, pageCount: 1, total: 2 });
    expect(searchPage([], false, 1)).toMatchObject({ pageCount: 1, total: 0 });
  });

  it("links to the same search on YouTube", () => {
    expect(youtubeSearchUrl("alex hormozi & co")).toBe("https://www.youtube.com/results?search_query=alex%20hormozi%20%26%20co");
  });
});

import { channelLinks, channelList, channelVideos, isChannelId, linkParts, subscribersLabel, youtubeChannelUrl } from "@/core/search";

describe("channel page", () => {
  it("shows the 12 newest of a list and opens with the long videos", () => {
    const videos = Array.from({ length: 30 }, (_, i) => video(i, i < 3));
    expect(channelVideos(videos)).toHaveLength(12);
    expect(channelVideos(videos)[0].title).toBe("Video 0");
    expect(channelList("shorts")).toBe("shorts");
    expect(channelList("live")).toBe("live");
    expect(channelList("anything")).toBe("videos");
    expect(channelList(undefined)).toBe("videos");
  });

  it("writes subscriber numbers in plain words", () => {
    expect(subscribersLabel(1)).toBe("1 subscriber");
    expect(subscribersLabel(950)).toBe("950 subscribers");
    expect(subscribersLabel(12_300)).toBe("12 thousand subscribers");
    expect(subscribersLabel(1_500)).toBe("1.5 thousand subscribers");
    expect(subscribersLabel(2_400_000)).toBe("2.4 million subscribers");
    expect(subscribersLabel(null)).toBeNull();
  });

  it("knows a channel id and its YouTube address", () => {
    const id = `UC${"a".repeat(22)}`;
    expect(isChannelId(id)).toBe(true);
    expect(isChannelId("UCshort")).toBe(false);
    expect(youtubeChannelUrl(id)).toBe(`https://www.youtube.com/channel/${id}`);
  });

  it("turns web addresses in the about text into links and leaves the rest as words", () => {
    expect(linkParts("Self improvement")).toEqual([{ text: "Self improvement" }]);
    expect(linkParts("Join: https://example.com/a?b=1. Also www.site.org/x) and javascript:alert(1)")).toEqual([
      { text: "Join: " },
      { text: "https://example.com/a?b=1", href: "https://example.com/a?b=1" },
      { text: ". Also " },
      { text: "www.site.org/x", href: "https://www.site.org/x" },
      { text: ") and javascript:alert(1)" },
    ]);
  });

  it("lists each address of the about text once, and nothing else", () => {
    expect(channelLinks("Self improvement")).toEqual([]);
    const links = channelLinks("https://www.example.com/shop/ and https://www.example.com/shop/ and http://insta.example/me");
    expect(links.map((l) => l.label)).toEqual(["example.com/shop", "insta.example/me"]);
    expect(links[0].href).toBe("https://www.example.com/shop/");
  });
});
