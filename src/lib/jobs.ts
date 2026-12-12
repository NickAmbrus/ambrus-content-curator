import { timingSafeEqual } from "node:crypto";

/** True when the request carries the shared job secret (x-cron-secret, or a Bearer token as Vercel cron sends). */
export function isAuthorizedJob(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given =
    request.headers.get("x-cron-secret") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Ask a Supabase Edge Function job to run now. Used right after someone adds channels. */
export async function runFunctionJob(name: "ingest-rss" | "enrich-videos" | "refresh-discovery"): Promise<boolean> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return false;
  try {
    const res = await fetch(`${base}/functions/v1/${name}`, {
      method: "POST",
      headers: { "x-cron-secret": secret, "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(50_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
