import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { checkUnsubscribe } from "@/lib/unsubscribe";

/** One-press unsubscribe, called by mail programs (RFC 8058). Only POST changes anything. */
export async function POST(request: NextRequest) {
  const u = request.nextUrl.searchParams.get("u") ?? "";
  const t = request.nextUrl.searchParams.get("t") ?? "";
  if (!checkUnsubscribe(u, t)) return Response.json({ ok: false }, { status: 400 });
  const { error } = await createAdminClient().from("profiles").update({ email_digest: false }).eq("user_id", u);
  return Response.json({ ok: !error }, { status: error ? 500 : 200 });
}
