import { assertEquals } from "jsr:@std/assert@1";
import { type ChannelInput, escapeLike, MESSAGES, parseChannelInput } from "./channel_input.ts";

const ID = "UCX6OQ3DkcsbYNE6H8uQQuVA";
const VID = "dQw4w9WgXcQ";

function expectAll(inputs: string[], expected: ChannelInput) {
  for (const input of inputs) assertEquals(parseChannelInput(input), expected, input);
}
function expectInvalid(inputs: unknown[], reason: keyof typeof MESSAGES) {
  for (const input of inputs) {
    assertEquals(parseChannelInput(input), { kind: "invalid", reason, message: MESSAGES[reason] }, String(input));
  }
}

Deno.test("accepts a bare channel id", () => {
  expectAll([ID, `  ${ID}  `, `\n${ID}\t`], {
    kind: "channel_id",
    channelId: ID,
  });
  assertEquals(parseChannelInput("UC-lHJZR3Gqxm24_Vd_AJ5Yw"), { kind: "channel_id", channelId: "UC-lHJZR3Gqxm24_Vd_AJ5Yw" });
});

Deno.test("accepts channel links in every spelling", () => {
  expectAll([
    `https://www.youtube.com/channel/${ID}`,
    `http://www.youtube.com/channel/${ID}`,
    `https://youtube.com/channel/${ID}`,
    `https://m.youtube.com/channel/${ID}`,
    `www.youtube.com/channel/${ID}`,
    `youtube.com/channel/${ID}`,
    `m.youtube.com/channel/${ID}/videos`,
    `https://www.youtube.com/channel/${ID}/featured?view_as=subscriber`,
    `https://WWW.YouTube.com/channel/${ID}/`,
    `<https://www.youtube.com/channel/${ID}>`,
  ], { kind: "channel_id", channelId: ID });
});

Deno.test("accepts handle links and bare handles", () => {
  expectAll([
    "@MrBeast",
    " @MrBeast ",
    "@MrBeast/",
    "https://www.youtube.com/@MrBeast",
    "https://youtube.com/@MrBeast",
    "https://m.youtube.com/@MrBeast",
    "http://youtube.com/@MrBeast",
    "www.youtube.com/@MrBeast",
    "m.youtube.com/@MrBeast",
    "youtube.com/@MrBeast",
    "youtube.com/@MrBeast/",
    "youtube.com/@MrBeast/videos",
    "https://www.youtube.com/@MrBeast/shorts",
    "https://www.youtube.com/@MrBeast/streams?si=abc",
    "https://www.youtube.com/@MrBeast?si=AbCdEf123",
    "https://www.youtube.com/@MrBeast#about",
  ], { kind: "handle", handle: "@MrBeast" });
  assertEquals(parseChannelInput("@veritasium.clips-2_x"), { kind: "handle", handle: "@veritasium.clips-2_x" });
});

Deno.test("accepts handles in other scripts, percent-encoded or not", () => {
  assertEquals(parseChannelInput("https://www.youtube.com/@%EC%B9%A8%EC%B0%A9%EB%A7%A8"), {
    kind: "handle",
    handle: "@침착맨",
  });
  assertEquals(parseChannelInput("@Tökéletes_Csatorna"), { kind: "handle", handle: "@Tökéletes_Csatorna" });
});

Deno.test("accepts the embedded live player of a channel", () => {
  assertEquals(parseChannelInput(`https://www.youtube.com/embed/live_stream?channel=${ID}`), {
    kind: "channel_id",
    channelId: ID,
  });
});

Deno.test("accepts old user links", () => {
  expectAll([
    "https://www.youtube.com/user/GoogleDevelopers",
    "youtube.com/user/GoogleDevelopers",
    "m.youtube.com/user/GoogleDevelopers/videos",
    "http://youtube.com/user/GoogleDevelopers?feature=watch",
  ], { kind: "username", username: "GoogleDevelopers" });
});

Deno.test("accepts every kind of video link", () => {
  expectAll([
    `https://www.youtube.com/watch?v=${VID}`,
    `https://youtube.com/watch?v=${VID}&t=42s`,
    `https://m.youtube.com/watch?v=${VID}&feature=youtu.be`,
    `youtube.com/watch?feature=share&v=${VID}`,
    `https://www.youtube.com/watch?v=${VID}&list=PLxyz&index=3`,
    `https://music.youtube.com/watch?v=${VID}`,
    `https://youtu.be/${VID}`,
    `youtu.be/${VID}?si=abcdef`,
    `https://youtu.be/${VID}?t=10`,
    `https://www.youtube.com/shorts/${VID}`,
    `youtube.com/shorts/${VID}?feature=share`,
    `https://www.youtube.com/live/${VID}`,
    `https://www.youtube.com/live/${VID}?si=xyz`,
    `https://www.youtube.com/embed/${VID}`,
    `https://www.youtube-nocookie.com/embed/${VID}?rel=0`,
    `https://www.youtube.com/v/${VID}`,
  ], { kind: "video", videoId: VID });
});

Deno.test("finds the YouTube link inside shared text", () => {
  assertEquals(parseChannelInput(`Look at this: https://youtu.be/${VID}?si=abc great stuff`), {
    kind: "video",
    videoId: VID,
  });
  assertEquals(parseChannelInput("my favourite (https://www.youtube.com/@MrBeast)."), {
    kind: "handle",
    handle: "@MrBeast",
  });
});

Deno.test("rejects custom /c/ links and legacy name links with the @name hint", () => {
  expectInvalid([
    "https://www.youtube.com/c/MrBeast6000",
    "youtube.com/c/MrBeast6000/videos",
    "m.youtube.com/c/Some%20Name",
    "https://www.youtube.com/GoogleDevelopers",
    "youtube.com/veritasium",
  ], "custom_url");
  assertEquals(MESSAGES.custom_url.includes("@name"), true);
});

Deno.test("rejects plain words with the @name hint", () => {
  expectInvalid([
    "MrBeast",
    "mr beast",
    "veritasium science videos",
    "programming", // eleven letters, the length of a video id, but still just a word
    VID,
    "UC123",
    "UCX6OQ3DkcsbYNE6H8uQQuV", // one character short
    `${ID}x`,
    "@",
    "@ab",
    "@has space",
    "@bad!name",
    "@" + "x".repeat(31),
  ], "plain_words");
  assertEquals(MESSAGES.plain_words.includes("@name"), true);
});

Deno.test("rejects links that are not YouTube", () => {
  expectInvalid([
    "https://vimeo.com/12345",
    "https://example.com/@MrBeast",
    "example.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/@MrBeast",
    "https://notyoutube.com/channel/" + ID,
    "ftp://youtube.com/@MrBeast",
    "https://",
  ], "not_youtube");
});

Deno.test("rejects YouTube links that point to neither a channel nor a video", () => {
  expectInvalid([
    "https://www.youtube.com/",
    "youtube.com",
    "https://www.youtube.com/watch",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf",
    "https://www.youtube.com/results?search_query=mrbeast",
    "https://www.youtube.com/feed/subscriptions",
    "https://www.youtube.com/channel/",
    "https://www.youtube.com/channel/UC123",
    "https://www.youtube.com/channel/not-a-channel-id",
    "https://www.youtube.com/shorts/",
    "https://www.youtube.com/embed/videoseries?list=PL123",
    "https://www.youtube.com/embed/live_stream",
    "https://www.youtube.com/embed/live_stream?channel=nope",
    "https://www.youtube.com/user/",
    "https://www.youtube.com/c/",
    "https://www.youtube.com/@",
    "https://www.youtube.com/@a",
    "https://youtu.be/",
    "https://youtu.be/tooshort",
    "https://www.youtube.com/hashtag/woodworking",
  ], "unsupported_link");
});

Deno.test("rejects empty, non-text and oversized input", () => {
  expectInvalid(["", "   ", "\n\t", null, undefined, 42, {}, ["@MrBeast"]], "empty");
  expectInvalid(["https://www.youtube.com/@MrBeast?x=" + "a".repeat(500)], "too_long");
});

Deno.test("every rejection carries one plain sentence or two", () => {
  for (const message of Object.values(MESSAGES)) {
    assertEquals(message.length > 10 && message.length < 160 && message.endsWith("."), true, message);
  }
});

Deno.test("escapeLike makes handles match literally", () => {
  assertEquals(escapeLike("@some_name"), "@some\\_name");
  assertEquals(escapeLike("@100%real"), "@100\\%real");
  assertEquals(escapeLike("@a\\b*"), "@a\\\\b");
});
