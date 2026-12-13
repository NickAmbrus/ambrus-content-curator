export interface PageInfo {
  /** 1-based page number, clamped into range when valid. */
  page: number;
  pageCount: number;
  /** Index of the first item on the page (inclusive) and the last (exclusive). */
  start: number;
  end: number;
  isLast: boolean;
  hasNext: boolean;
  hasPrev: boolean;
  /** False when the requested page does not exist. There is never a page after the last one. */
  valid: boolean;
}

export function pageCount(total: number, pageSize: number): number {
  if (pageSize < 1) throw new Error("pageSize must be at least 1");
  return Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
}

/** Parse a ?p= value. Anything that is not a positive whole number becomes page 1. */
export function parsePage(raw: string | string[] | undefined | null): number {
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (!s || !/^\d{1,6}$/.test(s)) return 1;
  const n = Number(s);
  return n >= 1 ? n : 1;
}

export function getPage(total: number, pageSize: number, requested: number): PageInfo {
  const count = pageCount(total, pageSize);
  const valid = Number.isInteger(requested) && requested >= 1 && requested <= count;
  const page = valid ? requested : Math.min(Math.max(1, Math.floor(requested) || 1), count);
  const start = (page - 1) * pageSize;
  const end = Math.min(total, start + pageSize);
  return { page, pageCount: count, start, end, isLast: page === count, hasNext: page < count, hasPrev: page > 1, valid };
}

/** The same answer for a digest that stores a page number on every video: only the number of pages matters. */
export function getStoredPage(pageCountStored: number, requested: number): PageInfo {
  const count = Math.max(1, Math.floor(pageCountStored));
  const valid = Number.isInteger(requested) && requested >= 1 && requested <= count;
  const page = valid ? requested : Math.min(Math.max(1, Math.floor(requested) || 1), count);
  return { page, pageCount: count, start: 0, end: 0, isLast: page === count, hasNext: page < count, hasPrev: page > 1, valid };
}
