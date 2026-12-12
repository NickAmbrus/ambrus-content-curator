import { createAdminClient } from "@/lib/supabase/server";
import { hasSupabase } from "@/lib/env";

/**
 * A tiny database read. Supabase pauses free projects after about a week
 * without requests, so Vercel's daily cron and a GitHub Action both call this.
 * It reveals nothing, so it needs no secret.
 */
export async function GET() {
  if (!hasSupabase() || !process.env.SUPABASE_SECRET_KEY) return Response.json({ ok: true, database: "not configured" });
  const admin = createAdminClient();
  const { error } = await admin.from("topics").select("id", { count: "exact", head: true });
  return Response.json({ ok: !error }, { status: error ? 503 : 200 });
}
