// Thin YouTube Data API v3 client. Nothing runs at import time.
// The key travels in a header, never in the URL, so it cannot end up in a log line.

// deno-lint-ignore no-explicit-any
type Json = any;

export class YouTubeApiError extends Error {
  /** HTTP status, 0 for a network error or timeout. */
  status: number;
  /** Google's reason code, for example "quotaExceeded" or "channelNotFound". */
  reason: string | null;
  constructor(status: number, reason: string | null, message: string) {
    super(message);
    this.name = "YouTubeApiError";
    this.status = status;
    this.reason = reason;
  }
  /** Trouble with the whole API (quota, outage, bad key) as opposed to one resource. */
  get systemic(): boolean {
    return this.status === 0 || this.status === 401 || this.status === 403 ||
      this.status === 429 || this.status >= 500;
  }
}

const BASE = "https://www.googleapis.com/youtube/v3/";

/**
 * `auth` is the app's own API key, or `{ bearer }` with a person's Google access
 * token for the one call that reads their own subscriptions.
 */
export async function ytGet(
  resource: "videos" | "channels" | "playlistItems" | "channelSections" | "search" | "subscriptions",
  params: Record<string, string | number | boolean>,
  auth: string | undefined | { bearer: string },
  timeoutMs = 10_000,
): Promise<Json> {
  if (!auth) throw new YouTubeApiError(0, "missingKey", "YOUTUBE_API_KEY is not set");
  const authHeader: Record<string, string> = typeof auth === "string" ? { "x-goog-api-key": auth } : { authorization: `Bearer ${auth.bearer}` };
  const url = new URL(resource, BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { ...authHeader, accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : "Error";
    throw new YouTubeApiError(0, name, `${resource}: network error (${name})`);
  }
  let body: Json = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const reason = body?.error?.errors?.[0]?.reason ?? null;
    throw new YouTubeApiError(res.status, reason, `${resource}: HTTP ${res.status}${reason ? ` (${reason})` : ""}`);
  }
  return body ?? {};
}

export function describeError(e: unknown): string {
  if (e instanceof Error) return e.message.slice(0, 300);
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message).slice(0, 300);
  return String(e).slice(0, 300);
}
