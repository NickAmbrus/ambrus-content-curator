import { describe, expect, it } from "vitest";
import { cleanPlaylistName, cleanPlaylistVideo, isoDurationSeconds, isPlaylistId, isVideoId, sortPlaylists, videosLabel, youtubeImportMessage, youtubeListVideos } from "@/core/playlists";

describe("playlists", () => {
  it("tidies a typed name and refuses an empty one", () => {
    expect(cleanPlaylistName("  Crypto   to watch ")).toBe("Crypto to watch");
    expect(cleanPlaylistName("   ")).toBeNull();
    expect(cleanPlaylistName("x".repeat(60))).toHaveLength(40);
  });

  it("knows a playlist id and a video id", () => {
    expect(isPlaylistId("3f2b0c1e-8a4d-4c2b-9f1e-0a1b2c3d4e5f")).toBe(true);
    expect(isPlaylistId("../etc")).toBe(false);
    expect(isVideoId("dQw4w9WgXcQ")).toBe(true);
    expect(isVideoId("too-short")).toBe(false);
  });

  it("keeps only checked fields of a video sent by the browser", () => {
    expect(cleanPlaylistVideo({ id: "bad", title: "x" })).toBeNull();
    expect(cleanPlaylistVideo({ id: "dQw4w9WgXcQ", title: "  " })).toBeNull();
    const v = cleanPlaylistVideo({
      id: "dQw4w9WgXcQ",
      title: " A title ",
      channel: "Someone",
      channelId: "UCQ4FNww3XoNgqIlkBqEAVCg",
      publishedAt: "2026-12-01T10:00:00Z",
      duration: 61.9,
      description: "",
      chapters: [{ t: 0, title: "Start" }, { t: -5, title: "No" }, { t: 30 }],
      extra: "dropped",
    });
    expect(v).toEqual({ id: "dQw4w9WgXcQ", title: "A title", channel: "Someone", publishedAt: "2026-12-01T10:00:00.000Z", duration: 61, description: null, chapters: [{ t: 0, title: "Start" }], channelId: "UCQ4FNww3XoNgqIlkBqEAVCg" });
    expect(cleanPlaylistVideo({ id: "dQw4w9WgXcQ", title: "T", publishedAt: "never", duration: -1 })).toMatchObject({ publishedAt: null, duration: null, chapters: null, channelId: null });
  });

  it("counts videos in plain words and puts the two ready-made lists first", () => {
    expect(videosLabel(1)).toBe("1 video");
    expect(videosLabel(0)).toBe("0 videos");
    const sorted = sortPlaylists([
      { kind: "custom", name: "music" },
      { kind: "liked", name: "Liked videos" },
      { kind: "custom", name: "Crypto" },
      { kind: "later", name: "Watch later" },
    ]);
    expect(sorted.map((l) => l.name)).toEqual(["Watch later", "Liked videos", "Crypto", "music"]);
  });

  it("reads YouTube's playlist answer and leaves private and deleted videos out", () => {
    const videos = youtubeListVideos([
      { snippet: { title: "A talk", videoOwnerChannelTitle: "Someone", videoOwnerChannelId: "UCQ4FNww3XoNgqIlkBqEAVCg", publishedAt: "2026-11-02T08:00:00Z", description: "About it" }, contentDetails: { videoId: "dQw4w9WgXcQ", videoPublishedAt: "2026-10-01T10:00:00Z" } },
      { snippet: { title: "Private video" }, contentDetails: { videoId: "aaaaaaaaaaa" } },
      { snippet: { title: "Twice" }, contentDetails: { videoId: "dQw4w9WgXcQ", videoPublishedAt: "2026-10-01T10:00:00Z" } },
      { snippet: { title: "No id" }, contentDetails: { videoPublishedAt: "2026-10-01T10:00:00Z" } },
    ]);
    expect(videos).toEqual([{ id: "dQw4w9WgXcQ", title: "A talk", channel: "Someone", publishedAt: "2026-10-01T10:00:00.000Z", addedAt: "2026-11-02T08:00:00.000Z", description: "About it", channelId: "UCQ4FNww3XoNgqIlkBqEAVCg" }]);
    expect(youtubeListVideos(null)).toEqual([]);
  });

  it("reads YouTube's video lengths", () => {
    expect(isoDurationSeconds("PT1H2M3S")).toBe(3723);
    expect(isoDurationSeconds("PT57S")).toBe(57);
    expect(isoDurationSeconds("P1DT1S")).toBe(86_401);
    expect(isoDurationSeconds("P0D")).toBeNull();
    expect(isoDurationSeconds("soon")).toBeNull();
  });

  it("says what an import did", () => {
    expect(youtubeImportMessage({ ok: "yt_imported", lists: "3", videos: "41" })).toBe("Copied from YouTube: 3 playlists with 41 videos.");
    expect(youtubeImportMessage({ ok: "yt_imported", lists: "0" })).toBe("YouTube shows no playlists for this Google account.");
    expect(youtubeImportMessage({ ok: "yt_imported", lists: "25", videos: "900", more: "4" })).toContain("4 more were left out");
    expect(youtubeImportMessage({ err: "google_denied" })).toContain("Nothing was changed");
    expect(youtubeImportMessage({})).toBeUndefined();
  });
});
