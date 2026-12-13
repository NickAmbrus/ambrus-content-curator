import { describe, expect, it } from "vitest";
import { DEMO_PAGE_SIZE, getDemoFeed } from "@/adapters/demo";
import { normalizeSubreddit, parseSubredditList, subredditLinks } from "@/adapters/reddit-links";

describe("demo feed", () => {
  const now = new Date("2026-12-12T12:00:00Z");

  it("hides the Shorts by default and ends after the last page", () => {
    const first = getDemoFeed({ page: 1, showShorts: false, now });
    expect(first.items).toHaveLength(DEMO_PAGE_SIZE);
    expect(first.total).toBe(14);
    // Four videos from followed channels per page, plus one suggestion while there are any.
    expect(first.items.filter((i) => i.reason === "following")).toHaveLength(DEMO_PAGE_SIZE - 1);
    expect(first.page.pageCount).toBe(4);
    const last = getDemoFeed({ page: 4, showShorts: false, now });
    expect(last.page.isLast).toBe(true);
    expect(last.items.length).toBeGreaterThan(0);
    expect(getDemoFeed({ page: 5, showShorts: false, now }).page.valid).toBe(false);
    const all = [1, 2, 3, 4].flatMap((p) => getDemoFeed({ page: p, showShorts: false, now }).items);
    expect(all.some((i) => i.isShort)).toBe(false);
    expect(new Set(all.map((i) => i.externalId)).size).toBe(14);
  });

  it("shows the Shorts when the filter is off", () => {
    const withShorts = getDemoFeed({ page: 1, showShorts: true, now });
    expect(withShorts.total).toBe(16);
  });
});

describe("reddit link cards", () => {
  it("cleans up subreddit names", () => {
    expect(normalizeSubreddit("r/AskHistorians")).toBe("AskHistorians");
    expect(normalizeSubreddit("/r/science")).toBe("science");
    expect(normalizeSubreddit("https://www.reddit.com/r/woodworking/top/")).toBe("woodworking");
    expect(normalizeSubreddit("books")).toBe("books");
    expect(normalizeSubreddit("not a name!")).toBeNull();
    expect(normalizeSubreddit("x")).toBeNull();
  });

  it("builds outbound links and never anything else", () => {
    expect(parseSubredditList("r/science, books  r/Science bad!name")).toEqual(["science", "books"]);
    const links = subredditLinks(["science"]);
    expect(links[0].href).toBe("https://www.reddit.com/r/science/top/?t=day");
  });
});
