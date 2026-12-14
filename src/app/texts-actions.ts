"use server";

import { cleanOverrides, type TextOverrides, withRename } from "@/core/texts";
import { createAdminClient, getUser } from "@/lib/supabase/server";

export type RenameResult = { ok: true; overrides: TextOverrides } | { ok: false; error: string };

/**
 * Rename one text of the site, or take a rename back (empty new text).
 * Only the owner may do this: the signed-in account whose id is in OWNER_USER_ID.
 */
export async function renameText(original: string, replacement: string): Promise<RenameResult> {
  const owner = process.env.OWNER_USER_ID;
  const user = await getUser();
  if (!owner || !user || user.id !== owner) return { ok: false, error: "Only the owner of this site can rename texts." };
  if (typeof original !== "string" || typeof replacement !== "string") return { ok: false, error: "There is no text to rename." };

  const admin = createAdminClient();
  const { data, error: readError } = await admin.from("app_config").select("value").eq("key", "text_overrides").maybeSingle();
  if (readError) return { ok: false, error: "The renamed texts could not be read. Please try again." };
  const next = withRename(cleanOverrides(data?.value), original, replacement);
  if ("error" in next && typeof next.error === "string") return { ok: false, error: next.error };
  const { error } = await admin.from("app_config").upsert({ key: "text_overrides", value: next as TextOverrides, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: "Saving did not work. Please try again." };
  return { ok: true, overrides: next as TextOverrides };
}
