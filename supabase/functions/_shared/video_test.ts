import { assertEquals } from "jsr:@std/assert@1";
import {
  channelFacts,
  classifyShort,
  featuredChannelIds,
  isLiveFlag,
  parseChapters,
  parseIsoDuration,
  toDimension,
  videoFacts,
} from "./video.ts";

Deno.test("parseIsoDuration reads the forms YouTube sends", () => {
  const cases: [string, number][] = [
    ["PT1H2M3S", 3723],
    ["PT57S", 57],
    ["PT3M", 180],
    ["PT3M34S", 214],
    ["PT49M40S", 2980],
    ["PT2H", 7200],
    ["PT0S", 0],
    ["P0D", 0],
    ["P1D", 86_400],
    ["P1DT2H3M4S", 93_784],
    ["P1W", 604_800],
    ["PT1H0M0S", 3600],
  ];
  for (const [input, seconds] of cases) assertEquals(parseIsoDuration(input), seconds, input);
});

Deno.test("parseIsoDuration returns null for anything unreadable", () => {
  for (const bad of ["", "P", "PT", "P1DT", "1:02:03", "PT1X", "T1H", "PT-5S", "PT1M2H"]) {
    assertEquals(parseIsoDuration(bad), null, bad);
  }
  assertEquals(parseIsoDuration(null), null);
  assertEquals(parseIsoDuration(undefined), null);
});

Deno.test("toDimension accepts numbers and numeric strings", () => {
  assertEquals(toDimension("563"), 563);
  assertEquals(toDimension(1000), 1000);
  assertEquals(toDimension(undefined), null);
  assertEquals(toDimension("abc"), null);
  assertEquals(toDimension(0), null);
});

Deno.test("classifyShort: the feed's /shorts/ link always wins", () => {
  assertEquals(classifyShort({ rssShort: true, durationSeconds: 900, embedWidth: 1000, embedHeight: 563 }), true);
  assertEquals(classifyShort({ rssShort: true, durationSeconds: null, embedWidth: null, embedHeight: null }), true);
});

Deno.test("classifyShort: short and vertical is a Short", () => {
  assertEquals(classifyShort({ rssShort: false, durationSeconds: 57, embedWidth: 563, embedHeight: 1000 }), true);
  assertEquals(classifyShort({ rssShort: false, durationSeconds: 180, embedWidth: 563, embedHeight: 1000 }), true);
});

Deno.test("classifyShort: too long, landscape, square or unknown is not a Short", () => {
  assertEquals(classifyShort({ rssShort: false, durationSeconds: 181, embedWidth: 563, embedHeight: 1000 }), false);
  assertEquals(classifyShort({ rssShort: false, durationSeconds: 57, embedWidth: 1000, embedHeight: 563 }), false);
  assertEquals(classifyShort({ rssShort: false, durationSeconds: 57, embedWidth: 1000, embedHeight: 1000 }), false);
  assertEquals(classifyShort({ rssShort: false, durationSeconds: 57, embedWidth: null, embedHeight: null }), false);
  assertEquals(classifyShort({ rssShort: false, durationSeconds: null, embedWidth: 563, embedHeight: 1000 }), false);
});

Deno.test("classifyShort: a vertical live stream with zero duration is not a Short", () => {
  assertEquals(classifyShort({ rssShort: false, durationSeconds: 0, embedWidth: 563, embedHeight: 1000 }), false);
});

Deno.test("isLiveFlag is true for live and upcoming only", () => {
  assertEquals(isLiveFlag("live"), true);
  assertEquals(isLiveFlag("upcoming"), true);
  assertEquals(isLiveFlag("none"), false);
  assertEquals(isLiveFlag(undefined), false);
});

Deno.test("videoFacts maps a vertical 57 second video (shape taken from the live API)", () => {
  const resource = {
    id: "34zsuyQn_W0",
    snippet: { liveBroadcastContent: "none", categoryId: "27" },
    contentDetails: { duration: "PT57S" },
    status: { embeddable: true },
    player: { embedHtml: "<iframe></iframe>", embedWidth: "563", embedHeight: "1000" },
  };
  assertEquals(videoFacts(resource, false), {
    duration_seconds: 57,
    is_live: false,
    embeddable: true,
    is_short: true,
    category_id: 27,
    chapters: null,
    description: null,
  });
});

Deno.test("videoFacts maps a normal video, an upcoming premiere and a blocked embed", () => {
  const normal = {
    snippet: { liveBroadcastContent: "none" },
    contentDetails: { duration: "PT49M40S" },
    status: { embeddable: true },
    player: { embedWidth: "1000", embedHeight: "563" },
  };
  assertEquals(videoFacts(normal, false), { duration_seconds: 2980, is_live: false, embeddable: true, is_short: false, category_id: null, chapters: null, description: null });

  const upcoming = { snippet: { liveBroadcastContent: "upcoming" }, contentDetails: {}, status: { embeddable: true }, player: {} };
  assertEquals(videoFacts(upcoming, false), { duration_seconds: null, is_live: true, embeddable: true, is_short: false, category_id: null, chapters: null, description: null });

  const blocked = { snippet: { liveBroadcastContent: "none" }, contentDetails: { duration: "PT5M" }, status: { embeddable: false } };
  assertEquals(videoFacts(blocked, true), { duration_seconds: 300, is_live: false, embeddable: false, is_short: true, category_id: null, chapters: null, description: null });
});

Deno.test("channelFacts picks the medium thumbnail, then the default one", () => {
  const resource = {
    id: "UCX6OQ3DkcsbYNE6H8uQQuVA",
    snippet: {
      title: "MrBeast",
      customUrl: "@mrbeast",
      thumbnails: { default: { url: "https://yt3.example/d.jpg" }, medium: { url: "https://yt3.example/m.jpg" } },
    },
    contentDetails: { relatedPlaylists: { likes: "", uploads: "UUX6OQ3DkcsbYNE6H8uQQuVA" } },
    topicDetails: { topicCategories: ["https://en.wikipedia.org/wiki/Entertainment", "https://en.wikipedia.org/wiki/Lifestyle_(sociology)"] },
  };
  assertEquals(channelFacts(resource), {
    external_id: "UCX6OQ3DkcsbYNE6H8uQQuVA",
    title: "MrBeast",
    handle: "@mrbeast",
    thumbnail_url: "https://yt3.example/m.jpg",
    uploads_playlist_id: "UUX6OQ3DkcsbYNE6H8uQQuVA",
    topics: ["Entertainment", "Lifestyle_(sociology)"],
  });
  const bare = { id: "UCaaaaaaaaaaaaaaaaaaaaaa", snippet: { thumbnails: { default: { url: "https://yt3.example/d.jpg" } } } };
  assertEquals(channelFacts(bare), {
    external_id: "UCaaaaaaaaaaaaaaaaaaaaaa",
    title: "UCaaaaaaaaaaaaaaaaaaaaaa",
    handle: null,
    thumbnail_url: "https://yt3.example/d.jpg",
    uploads_playlist_id: null,
    // No topics in the answer: null, so stored ones are never wiped by a call that did not ask for them.
    topics: null,
  });
  assertEquals(channelFacts(undefined), null);
  assertEquals(channelFacts({}), null);
});

Deno.test("featuredChannelIds reads multiplechannels sections only, without repeats or the channel itself", () => {
  const own = "UCown0000000000000000000";
  const a = "UCaaaaaaaaaaaaaaaaaaaaaa";
  const b = "UCbbbbbbbbbbbbbbbbbbbbbb";
  const sections = [
    { snippet: { type: "recentuploads" } },
    { snippet: { type: "singleplaylist" }, contentDetails: { playlists: ["PL123"] } },
    { snippet: { type: "multiplechannels" }, contentDetails: { channels: [a, own, b, "not-a-channel"] } },
    { snippet: { type: "multipleChannels" }, contentDetails: { channels: [b, "UCcccccccccccccccccccccc"] } },
  ];
  assertEquals(featuredChannelIds(sections, own), [a, b, "UCcccccccccccccccccccccc"]);
  assertEquals(featuredChannelIds(sections, own, 2), [a, b]);
  assertEquals(featuredChannelIds([], own), []);
});

Deno.test("parseChapters reads the timestamp list of a description", () => {
  const description = [
    "In this video we cover a lot.",
    "",
    "0:00 Intro",
    "1:35 - Why it matters",
    "(12:04) The method",
    "1:02:10 | Questions",
    "",
    "Follow me: https://example.com",
  ].join("\n");
  assertEquals(parseChapters(description, 4000), [
    { t: 0, title: "Intro" },
    { t: 95, title: "Why it matters" },
    { t: 724, title: "The method" },
    { t: 3730, title: "Questions" },
  ]);
});

Deno.test("parseChapters accepts the time after the title", () => {
  assertEquals(parseChapters("Intro 0:00\nPart one - 2:00\nPart two [5:30]", 900), [
    { t: 0, title: "Intro" },
    { t: 120, title: "Part one" },
    { t: 330, title: "Part two" },
  ]);
});

Deno.test("parseChapters needs a start at 0:00, three entries and rising times", () => {
  assertEquals(parseChapters("1:00 One\n2:00 Two\n3:00 Three", 900), null);
  assertEquals(parseChapters("0:00 One\n2:00 Two", 900), null);
  assertEquals(parseChapters("no times here", 900), null);
  assertEquals(parseChapters(undefined, 900), null);
  // A time that goes backwards or lies beyond the end is skipped.
  assertEquals(parseChapters("0:00 A\n5:00 B\n3:00 C\n6:00 D\n20:00 E", 900), [
    { t: 0, title: "A" },
    { t: 300, title: "B" },
    { t: 360, title: "D" },
  ]);
});
