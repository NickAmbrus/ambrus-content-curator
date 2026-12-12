// Server-side helpers shared by the functions. Nothing here touches the
// network or the environment until a function is called.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export type Admin = SupabaseClient;

export function adminClient(): Admin {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SB_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase URL or admin key is not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

/** Same-length, constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

/** Scheduled jobs send the shared secret in `x-cron-secret`. */
export function cronAuthorized(req: Request, secret = Deno.env.get("CRON_SECRET")): boolean {
  const given = req.headers.get("x-cron-secret");
  if (!secret || !given) return false;
  return safeEqual(given, secret);
}

/** Guard for the cron functions. Returns a response to send, or null to carry on. */
export function rejectUnlessCron(req: Request): Response | null {
  if (!cronAuthorized(req)) return json({ ok: false, error: "forbidden" }, 403);
  if (req.method !== "POST") return json({ ok: false, error: "method not allowed" }, 405);
  return null;
}

export async function getConfig(admin: Admin, keys: string[]): Promise<Record<string, unknown>> {
  const { data, error } = await admin.from("app_config").select("key, value").in("key", keys);
  if (error) throw new Error(`app_config: ${error.message}`);
  const out: Record<string, unknown> = {};
  for (const row of data ?? []) out[row.key] = row.value;
  return out;
}

export function capFrom(config: Record<string, unknown>, key: string, fallback: number): number {
  const n = Number(config[key]);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

/** Reserve units of a daily budget. False when the cap would be exceeded. */
export async function reserveQuota(
  admin: Admin,
  bucket: "search" | "general",
  n: number,
  cap: number,
): Promise<boolean> {
  const { data, error } = await admin.rpc("reserve_quota", { p_bucket: bucket, p_n: n, p_cap: cap });
  if (error) throw new Error(`reserve_quota: ${error.message}`);
  return data === true;
}

export async function startJob(admin: Admin, job: string): Promise<number | null> {
  const { data, error } = await admin.from("job_runs").insert({ job }).select("id").single();
  if (error) {
    console.error(`job_runs insert failed: ${error.message}`);
    return null;
  }
  return data.id as number;
}

export async function finishJob(
  admin: Admin,
  id: number | null,
  job: string,
  ok: boolean,
  detail: unknown,
): Promise<void> {
  const finished_at = new Date().toISOString();
  const { error } = id === null
    ? await admin.from("job_runs").insert({ job, finished_at, ok, detail })
    : await admin.from("job_runs").update({ finished_at, ok, detail }).eq("id", id);
  if (error) console.error(`job_runs update failed: ${error.message}`);
}

/** Read every row of a query, 1000 at a time (PostgREST caps a single answer). */
export async function fetchAll<T>(
  // deno-lint-ignore no-explicit-any
  page: (from: number, to: number) => PromiseLike<{ data: any; error: { message: string } | null }>,
  maxRows = 20_000,
): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; from < maxRows; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < size) break;
  }
  return out;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
