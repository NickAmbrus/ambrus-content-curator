import type { SearchResult } from "@/core/search";
import type { Db } from "./supabase/server";

export type YoutubeSearch =
  | { ok: true; results: SearchResult[] }
  | { ok: false; reason: "limit" | "signin" | "failed"; message: string };

/**
 * Ask the server function for a YouTube search. It answers from its store when
 * the same words were searched in the last day, so only a new search uses the
 * daily allowance.
 */
export async function youtubeSearch(supabase: Db, q: string): Promise<YoutubeSearch> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!token || !base) return { ok: false, reason: "signin", message: "Please sign in again." };
  try {
    const res = await fetch(`${base}/functions/v1/search-youtube`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ q }),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string; error?: string; results?: SearchResult[] } | null;
    if (body?.ok && Array.isArray(body.results)) return { ok: true, results: body.results };
    const reason = body?.reason === "limit" || body?.reason === "signin" ? body.reason : "failed";
    return { ok: false, reason, message: body?.error ?? "The search did not work. Please try again." };
  } catch {
    return { ok: false, reason: "failed", message: "YouTube did not answer in time. Please try again." };
  }
}
