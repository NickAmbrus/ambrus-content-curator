import { assertEquals } from "jsr:@std/assert@1";
import {
  channelFacts,
  classifyShort,
  featuredChannelIds,
  isLiveFlag,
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
    snippet: { liveBroadcastContent: "none" },
    contentDetails: { duration: "PT57S" },
    status: { embeddable: true },
    player: { embedHtml: "<iframe></iframe>", embedWidth: "563", embedHeight: "1000" },
  };
  assertEquals(videoFacts(resource, false), {
    duration_seconds: 57,
    is_live: false,
    embeddable: true,
    is_short: true,
  });
});

Deno.test("videoFacts maps a normal video, an upcoming premiere and a blocked embed", () => {
  const normal = {
    snippet: { liveBroadcastContent: "none" },
    contentDetails: { duration: "PT49M40S" },
    status: { embeddable: true },
    player: { embedWidth: "1000", embedHeight: "563" },
  };
  assertEquals(videoFacts(normal, false), { duration_seconds: 2980, is_live: false, embeddable: true, is_short: false });

  const upcoming = { snippet: { liveBroadcastContent: "upcoming" }, contentDetails: {}, status: { embeddable: true }, player: {} };
  assertEquals(videoFacts(upcoming, false), { duration_seconds: null, is_live: true, embeddable: true, is_short: false });

  const blocked = { snippet: { liveBroadcastContent: "none" }, contentDetails: { duration: "PT5M" }, status: { embeddable: false } };
  assertEquals(videoFacts(blocked, true), { duration_seconds: 300, is_live: false, embeddable: false, is_short: true });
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
  };
  assertEquals(channelFacts(resource), {
    external_id: "UCX6OQ3DkcsbYNE6H8uQQuVA",
    title: "MrBeast",
    handle: "@mrbeast",
    thumbnail_url: "https://yt3.example/m.jpg",
    uploads_playlist_id: "UUX6OQ3DkcsbYNE6H8uQQuVA",
  });
  const bare = { id: "UCaaaaaaaaaaaaaaaaaaaaaa", snippet: { thumbnails: { default: { url: "https://yt3.example/d.jpg" } } } };
  assertEquals(channelFacts(bare), {
    external_id: "UCaaaaaaaaaaaaaaaaaaaaaa",
    title: "UCaaaaaaaaaaaaaaaaaaaaaa",
    handle: null,
    thumbnail_url: "https://yt3.example/d.jpg",
    uploads_playlist_id: null,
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
