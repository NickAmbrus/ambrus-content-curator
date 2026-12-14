import { describe, expect, it } from "vitest";
import { cleanPlaylistName, cleanPlaylistVideo, isPlaylistId, isVideoId, sortPlaylists, videosLabel } from "@/core/playlists";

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
      publishedAt: "2026-12-01T10:00:00Z",
      duration: 61.9,
      description: "",
      chapters: [{ t: 0, title: "Start" }, { t: -5, title: "No" }, { t: 30 }],
      extra: "dropped",
    });
    expect(v).toEqual({ id: "dQw4w9WgXcQ", title: "A title", channel: "Someone", publishedAt: "2026-12-01T10:00:00.000Z", duration: 61, description: null, chapters: [{ t: 0, title: "Start" }] });
    expect(cleanPlaylistVideo({ id: "dQw4w9WgXcQ", title: "T", publishedAt: "never", duration: -1 })).toMatchObject({ publishedAt: null, duration: null, chapters: null });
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
});
