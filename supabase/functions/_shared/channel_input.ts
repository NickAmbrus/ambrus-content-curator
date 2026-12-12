// Understanding what a person pasted into "add a channel". Pure: no network, no environment.

export const CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{22}$/;
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
// YouTube handles: 3 to 30 letters, digits, dots, hyphens, underscores (any script).
const HANDLE_RE = /^[\p{L}\p{N}._\-·]{3,30}$/u;
const USERNAME_RE = /^[A-Za-z0-9._-]{1,60}$/;

export const MAX_INPUT_LENGTH = 400;

export type InvalidReason =
  | "empty"
  | "too_long"
  | "custom_url"
  | "plain_words"
  | "not_youtube"
  | "unsupported_link";

export type ChannelInput =
  | { kind: "channel_id"; channelId: string }
  /** Always starts with "@". */
  | { kind: "handle"; handle: string }
  | { kind: "username"; username: string }
  | { kind: "video"; videoId: string }
  | { kind: "invalid"; reason: InvalidReason; message: string };

export const MESSAGES: Record<InvalidReason, string> = {
  empty: "Paste a YouTube channel link or a video link first.",
  too_long: "That is too long to be a YouTube link.",
  custom_url:
    "YouTube cannot look up that kind of link. Open the channel on YouTube and paste the link that contains @name instead.",
  plain_words:
    "Names cannot be looked up. Open the channel on YouTube and paste its link, the one that contains @name.",
  not_youtube: "That is not a YouTube link. Paste a link to a YouTube channel or video.",
  unsupported_link:
    "That link does not point to a channel or a video. Paste a link to a YouTube channel or to one of its videos.",
};

function invalid(reason: InvalidReason): ChannelInput {
  return { kind: "invalid", reason, message: MESSAGES[reason] };
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);
// First path segments that are YouTube pages, never a channel's old custom name.
const RESERVED = new Set([
  "watch", "shorts", "live", "embed", "v", "channel", "user", "c", "playlist", "results",
  "feed", "hashtag", "gaming", "premium", "music", "kids", "account", "post", "clip", "source",
  "t", "about", "howyoutubeworks", "redirect", "attribution_link", "oembed", "signin", "upload",
]);

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function fromUrl(candidate: string): ChannelInput {
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return invalid("not_youtube");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return invalid("not_youtube");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const segments = url.pathname.split("/").filter(Boolean).map(safeDecode);

  if (host === "youtu.be" || host === "www.youtu.be") {
    return VIDEO_ID_RE.test(segments[0] ?? "")
      ? { kind: "video", videoId: segments[0] }
      : invalid("unsupported_link");
  }
  if (!YOUTUBE_HOSTS.has(host)) return invalid("not_youtube");

  const first = segments[0] ?? "";
  const second = segments[1] ?? "";

  if (first.startsWith("@")) {
    const name = first.slice(1);
    return HANDLE_RE.test(name) ? { kind: "handle", handle: `@${name}` } : invalid("unsupported_link");
  }
  switch (first.toLowerCase()) {
    case "channel":
      return CHANNEL_ID_RE.test(second)
        ? { kind: "channel_id", channelId: second }
        : invalid("unsupported_link");
    case "user":
      return USERNAME_RE.test(second)
        ? { kind: "username", username: second }
        : invalid("unsupported_link");
    case "c":
      return second ? invalid("custom_url") : invalid("unsupported_link");
    case "watch": {
      const v = url.searchParams.get("v") ?? "";
      return VIDEO_ID_RE.test(v) ? { kind: "video", videoId: v } : invalid("unsupported_link");
    }
    case "shorts":
    case "live":
    case "embed":
    case "v":
      if (second === "live_stream") {
        // Embedded "whatever this channel is streaming" player.
        const channel = url.searchParams.get("channel") ?? "";
        return CHANNEL_ID_RE.test(channel) ? { kind: "channel_id", channelId: channel } : invalid("unsupported_link");
      }
      if (second === "videoseries") return invalid("unsupported_link"); // a playlist player
      return VIDEO_ID_RE.test(second)
        ? { kind: "video", videoId: second }
        : invalid("unsupported_link");
  }
  // youtube.com/SomeName is the oldest form of a custom link.
  if (segments.length >= 1 && !RESERVED.has(first.toLowerCase())) return invalid("custom_url");
  return invalid("unsupported_link");
}

const LINK_IN_TEXT_RE =
  /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s<>"'()]*/i;

function looksLikeLink(token: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(token) || /^[^\s/@]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(token);
}

/** Work out what the pasted text refers to, without talking to YouTube. */
export function parseChannelInput(raw: unknown): ChannelInput {
  if (typeof raw !== "string") return invalid("empty");
  const text = raw.trim().replace(/^<+|>+$/g, "").trim();
  if (!text) return invalid("empty");
  if (text.length > MAX_INPUT_LENGTH) return invalid("too_long");

  const tokens = text.split(/\s+/);
  if (tokens.length > 1) {
    // Shared text such as "Watch this: https://youtu.be/...". Use the first YouTube link in it.
    const link = LINK_IN_TEXT_RE.exec(text)?.[0];
    return link ? fromUrl(link.replace(/[.,;:!?]+$/, "")) : invalid("plain_words");
  }

  if (CHANNEL_ID_RE.test(text)) return { kind: "channel_id", channelId: text };
  if (text.startsWith("@")) {
    const name = text.slice(1).replace(/\/+$/, "");
    return HANDLE_RE.test(name) ? { kind: "handle", handle: `@${name}` } : invalid("plain_words");
  }
  if (looksLikeLink(text)) return fromUrl(text);
  return invalid("plain_words");
}

/** Escape a value for a PostgREST `ilike` filter so it matches literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`).replace(/\*/g, "");
}
