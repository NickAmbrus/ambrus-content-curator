import { buildFeed } from "@/core/feed";
import { getStoredPage, type PageInfo } from "@/core/paging";
import type { Candidate, Reason } from "@/core/types";
import type { FeedCardItem } from "./types";

/**
 * Demo data: open movies published by the Blender Foundation and Blender Studio.
 * Titles, lengths and channels are real. Publication times are invented so the
 * demo always looks like a fresh digest, and two clips are marked as Shorts to
 * show the filter. The list goes through the same feed builder as real digests.
 */
interface DemoVideo {
  id: string;
  title: string;
  channel: string;
  seconds: number;
  hoursAgo: number;
  short?: boolean;
  reason?: Reason;
}

const VIDEOS: DemoVideo[] = [
  { id: "u9lj-c29dxI", title: "WING IT! - Blender Open Movie", channel: "Blender Studio", seconds: 238, hoursAgo: 2 },
  { id: "UXqq0ZvbOnk", title: "CHARGE - Blender Open Movie", channel: "Blender Studio", seconds: 263, hoursAgo: 5 },
  { id: "WwHux5QZfC8", title: "Tears of Steel - Teaser", channel: "MangoOpenMovie", seconds: 40, hoursAgo: 6, reason: "similar" },
  { id: "_cMxraX_5RE", title: "Sprite Fright - Blender Open Movie", channel: "Blender Studio", seconds: 630, hoursAgo: 9 },
  { id: "PVGeM40dABA", title: "Coffee Run - Blender Open Movie", channel: "Blender Studio", seconds: 185, hoursAgo: 14 },
  { id: "WhWc3b3KhnY", title: "Spring - Blender Open Movie", channel: "Blender Studio", seconds: 465, hoursAgo: 20 },
  { id: "pKmSdY56VtY", title: "HERO - Blender Grease Pencil Showcase", channel: "Blender", seconds: 237, hoursAgo: 26 },
  { id: "mN0zPOpADL4", title: "Agent 327: Operation Barbershop", channel: "Blender Studio", seconds: 232, hoursAgo: 31 },
  { id: "SkVqJ1SGeL0", title: "Caminandes 3: Llamigos", channel: "Blender", seconds: 151, hoursAgo: 38, short: true },
  { id: "Z4C82eyhwgU", title: "Caminandes 2: Gran Dillama", channel: "Blender", seconds: 147, hoursAgo: 40, short: true },
  { id: "lqiN98z6Dak", title: "Glass Half - Blender animated cartoon", channel: "Blender", seconds: 194, hoursAgo: 44 },
  { id: "Y-rmzh0PI3c", title: "Cosmos Laundromat - First Cycle", channel: "Blender", seconds: 731, hoursAgo: 50 },
  { id: "R6MlUcmOul8", title: "Tears of Steel - Blender VFX Open Movie", channel: "Blender", seconds: 735, hoursAgo: 57 },
  { id: "eRsGyueVLvQ", title: "Sintel - Open Movie by Blender Foundation", channel: "Blender", seconds: 888, hoursAgo: 63 },
  { id: "aqz-KE-bpKQ", title: "Big Buck Bunny - Official Blender Foundation Short Film", channel: "Blender", seconds: 635, hoursAgo: 70 },
  { id: "TLkA0RELQ1g", title: "Elephants Dream", channel: "Blender", seconds: 655, hoursAgo: 76 },
];

export const DEMO_PAGE_SIZE = 5;

export interface DemoFeed {
  items: FeedCardItem[];
  page: PageInfo;
  total: number;
}

export function getDemoVideo(id: string): DemoVideo | undefined {
  return VIDEOS.find((v) => v.id === id);
}

export function getDemoFeed(opts: { page: number; showShorts: boolean; now?: Date }): DemoFeed {
  const now = opts.now ?? new Date();
  const byId = new Map(VIDEOS.map((v) => [v.id, v]));
  const candidates: Candidate[] = VIDEOS.map((v) => ({
    id: v.id,
    sourceId: v.channel,
    publishedAt: new Date(now.getTime() - v.hoursAgo * 3_600_000).toISOString(),
    durationSeconds: v.seconds,
    isShort: v.short ?? false,
    rssShort: v.short ?? false,
    isLive: false,
    embeddable: true,
    reason: v.reason ?? "following",
  }));
  const entries = buildFeed(candidates, {
    hideShorts: !opts.showShorts,
    maxItems: 16,
    followedPerPage: DEMO_PAGE_SIZE - 1,
    suggestedPerPage: 1,
    trending: false,
    perSourceCap: 12, // the demo has only three channels
  });
  const page = getStoredPage(Math.max(1, ...entries.map((e) => e.page)), opts.page);
  const suffix = `?p=${page.page}${opts.showShorts ? "&shorts=1" : ""}`;
  const items = entries.flatMap((e, position) => {
    if (e.page !== page.page) return [];
    const v = byId.get(e.id)!;
    return {
      position,
      kind: "youtube_video" as const,
      externalId: v.id,
      title: v.title,
      sourceTitle: v.channel,
      publishedAt: candidates.find((c) => c.id === v.id)!.publishedAt,
      durationSeconds: v.seconds,
      isShort: v.short ?? false,
      reason: e.reason,
      opened: false,
      href: `/demo/watch/${v.id}${suffix}`,
    };
  });
  return { items, page, total: entries.length };
}
