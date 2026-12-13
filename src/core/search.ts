import type { Chapter } from "./types";

/** One video of a stored YouTube search answer. */
export interface SearchResult {
  id: string;
  title: string;
  channel: string;
  publishedAt: string;
  duration: number | null;
  isShort: boolean;
  description: string | null;
  chapters: Chapter[] | null;
}

/** A search shows this many videos, then hands over to YouTube. */
export const SEARCH_TOTAL = 12;
export const SEARCH_PAGE_SIZE = 6;

/** The form a search is stored and compared in. The server function uses the same rule. */
export function normalizeQuery(input: unknown): string {
  return String(typeof input === "string" ? input : "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80);
}

export interface SearchPage {
  items: SearchResult[];
  page: number;
  pageCount: number;
  total: number;
}

/** The top videos of an answer, cut into pages. Shorts are left out for people who hide them. */
export function searchPage(results: SearchResult[], hideShorts: boolean, page: number): SearchPage {
  const top = results.filter((r) => !(hideShorts && r.isShort)).slice(0, SEARCH_TOTAL);
  const pageCount = Math.max(1, Math.ceil(top.length / SEARCH_PAGE_SIZE));
  const current = Number.isInteger(page) ? Math.min(Math.max(page, 1), pageCount) : 1;
  return { items: top.slice((current - 1) * SEARCH_PAGE_SIZE, current * SEARCH_PAGE_SIZE), page: current, pageCount, total: top.length };
}

/** The same search on YouTube itself. */
export function youtubeSearchUrl(q: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}
