/** Address helpers for YouTube. All fetching happens in the Supabase Edge Functions. */

export const YOUTUBE_TERMS_URL = "https://www.youtube.com/t/terms";
export const GOOGLE_PRIVACY_URL = "https://policies.google.com/privacy";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function isVideoId(id: string): boolean {
  return VIDEO_ID.test(id);
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function channelUrl(channelId: string): string {
  return `https://www.youtube.com/channel/${encodeURIComponent(channelId)}`;
}

/** 320x180, 16:9, no black bars. */
export function thumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
}

/**
 * Player settings. The app's own buttons sit below the player and nothing is
 * drawn on top of it, as YouTube's rules require.
 *   controls=0     the app supplies play, pause and seek below the video
 *   rel=0          YouTube limits its related videos to the same channel
 *   playsinline=1  phones play in the page
 * There is no autoplay parameter: a video starts only when the reader starts it.
 */
export const PLAYER_VARS = {
  controls: 0,
  rel: 0,
  playsinline: 1,
  iv_load_policy: 3,
  fs: 0,
} as const;

/** Privacy-enhanced host. Works today but is not documented for the IFrame API, so it can be switched off. */
export const PLAYER_HOST =
  process.env.NEXT_PUBLIC_YT_NOCOOKIE === "0" ? "https://www.youtube.com" : "https://www.youtube-nocookie.com";
