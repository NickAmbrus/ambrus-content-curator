import { cleanOverrides, type TextOverrides } from "@/core/texts";
import { createAdminClient } from "@/lib/supabase/server";

let kept: { at: number; overrides: TextOverrides } | null = null;

/** The owner's renamed texts, for texts the server writes itself: emails and notifications. Kept for a minute. */
export async function serverOverrides(): Promise<TextOverrides> {
  if (kept && Date.now() - kept.at < 60_000) return kept.overrides;
  try {
    const { data } = await createAdminClient().from("app_config").select("value").eq("key", "text_overrides").maybeSingle();
    kept = { at: Date.now(), overrides: cleanOverrides(data?.value) };
    return kept.overrides;
  } catch {
    return kept?.overrides ?? {};
  }
}
