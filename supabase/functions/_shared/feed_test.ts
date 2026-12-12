import { assert, assertEquals } from "jsr:@std/assert@1";
import { newestPublishedMs, parseFeed, recentEntries, thumbnailFor } from "./feed.ts";
import { decodeEntities } from "./text.ts";

const xml = await Deno.readTextFile(new URL("./testdata/channel_feed.xml", import.meta.url));
const NOW = Date.parse("2026-12-12T12:00:00Z");

Deno.test("parseFeed reads the channel title and decodes entities", () => {
  const feed = parseFeed(xml);
  assert(feed);
  assertEquals(feed.title, "Tools & Timber");
});

Deno.test("parseFeed keeps valid entries and skips ones without an id or a date", () => {
  const feed = parseFeed(xml)!;
  assertEquals(feed.entries.map((e) => e.videoId), ["shortAAAAA1", "long-BBBB_2", "oldCCCCCCC3"]);
});

Deno.test("parseFeed marks a /shorts/ link as a Short and nothing else", () => {
  const [short, long, old] = parseFeed(xml)!.entries;
  assertEquals(short.rssShort, true);
  assertEquals(short.link, "https://www.youtube.com/shorts/shortAAAAA1");
  assertEquals(long.rssShort, false);
  assertEquals(long.link, "https://www.youtube.com/watch?v=long-BBBB_2");
  // href written before rel
  assertEquals(old.link, "https://www.youtube.com/watch?v=oldCCCCCCC3");
  assertEquals(old.rssShort, false);
});

Deno.test("parseFeed reads title, date and thumbnail of an entry", () => {
  const [short, long] = parseFeed(xml)!.entries;
  assertEquals(short.title, "Sharpen a chisel in 40 seconds");
  assertEquals(short.publishedAt, "2026-12-11T17:00:54.000Z");
  assertEquals(short.thumbnailUrl, "https://i.ytimg.com/vi/shortAAAAA1/hqdefault.jpg");
  assertEquals(
    long.title,
    'Building a workbench: mortise & tenon, "the hard way" – part 1 <full build> it\'s done',
  );
});

Deno.test("recentEntries drops entries older than 21 days", () => {
  const feed = parseFeed(xml)!;
  assertEquals(recentEntries(feed.entries, NOW).map((e) => e.videoId), ["shortAAAAA1", "long-BBBB_2"]);
  // exactly on the boundary is kept, one millisecond past is not
  const edge = [{ publishedAt: new Date(NOW - 21 * 86_400_000).toISOString() }];
  assertEquals(recentEntries(edge, NOW).length, 1);
  assertEquals(recentEntries(edge, NOW + 1).length, 0);
});

Deno.test("newestPublishedMs finds the newest entry whatever the order", () => {
  const feed = parseFeed(xml)!;
  assertEquals(newestPublishedMs(feed.entries), Date.parse("2026-12-11T17:00:54Z"));
  assertEquals(newestPublishedMs([...feed.entries].reverse()), Date.parse("2026-12-11T17:00:54Z"));
  assertEquals(newestPublishedMs([]), null);
});

Deno.test("parseFeed returns null for something that is not a feed", () => {
  assertEquals(parseFeed("<!DOCTYPE html><html><body>404 Not Found</body></html>"), null);
  assertEquals(parseFeed(""), null);
});

Deno.test("parseFeed accepts a feed with no entries", () => {
  const empty = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Quiet channel</title></feed>`;
  assertEquals(parseFeed(empty), { title: "Quiet channel", entries: [] });
});

Deno.test("parseFeed ignores a repeated video id", () => {
  const entry = `<entry><yt:videoId>dupEEEEEEE5</yt:videoId><title>A</title>` +
    `<link rel="alternate" href="https://www.youtube.com/watch?v=dupEEEEEEE5"/>` +
    `<published>2026-12-10T00:00:00+00:00</published></entry>`;
  const feed = parseFeed(`<feed><title>T</title>${entry}${entry}</feed>`)!;
  assertEquals(feed.entries.length, 1);
});

Deno.test("thumbnailFor builds the hqdefault address", () => {
  assertEquals(thumbnailFor("dQw4w9WgXcQ"), "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
});

Deno.test("decodeEntities handles named, decimal and hex forms and leaves unknown ones", () => {
  assertEquals(decodeEntities("a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39; &#x1F600; &apos;"), "a & b <c> \"d\" 'e' \u{1F600} '");
  assertEquals(decodeEntities("&unknown; &#0; 100% &"), "&unknown; &#0; 100% &");
  // decoded once only
  assertEquals(decodeEntities("&amp;lt;"), "&lt;");
});
