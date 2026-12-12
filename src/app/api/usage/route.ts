import type { NextRequest } from "next/server";
import { budgetState } from "@/core/budget";
import { createClient } from "@/lib/supabase/server";

/**
 * The page reports how many seconds it was in the foreground. The database
 * decides how much of that to believe (see add_usage) and answers with
 * today's total.
 */
export async function POST(request: NextRequest) {
  let seconds = 0;
  try {
    const body = JSON.parse(await request.text()) as { seconds?: unknown };
    seconds = typeof body.seconds === "number" && Number.isFinite(body.seconds) ? Math.floor(body.seconds) : 0;
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return Response.json({ ok: false }, { status: 401 });

  const { data: total, error } = await supabase.rpc("add_usage", { p_seconds: seconds });
  if (error) return Response.json({ ok: false }, { status: 500 });
  const { data: profile } = await supabase.from("profiles").select("daily_minutes").eq("user_id", auth.user.id).maybeSingle();
  const state = budgetState(profile?.daily_minutes ?? null, total ?? 0);
  return Response.json({ ok: true, usedSeconds: state.usedSeconds, remainingSeconds: state.remainingSeconds, exhausted: state.exhausted });
}
