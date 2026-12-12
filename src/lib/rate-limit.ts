import { headers } from "next/headers";
import type { Db } from "./supabase/server";

/** Best guess at the visitor's address, for rate limiting only. Never stored on its own. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}

/** True when the call is allowed. Fails open if the database cannot be reached. */
export async function allow(admin: Db, key: string, windowSeconds: number, max: number): Promise<boolean> {
  const { data, error } = await admin.rpc("hit_rate_limit", { p_key: key, p_window_seconds: windowSeconds, p_max: max });
  if (error) return true;
  return data !== false;
}
