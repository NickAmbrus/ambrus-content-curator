import { NextResponse } from "next/server";
import { cleanOverrides } from "@/core/texts";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** The texts the owner renamed. Public: every visitor's page applies them. */
export async function GET() {
  let overrides = {};
  try {
    const { data } = await createAdminClient().from("app_config").select("value").eq("key", "text_overrides").maybeSingle();
    overrides = cleanOverrides(data?.value);
  } catch {
    overrides = {};
  }
  return NextResponse.json({ overrides }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=300" } });
}
