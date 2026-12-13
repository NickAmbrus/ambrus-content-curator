import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Database } from "./database.types";

export type Db = SupabaseClient<Database>;
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

function publicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured. See .env.example.");
  return { url, key };
}

/** Client that acts as the signed-in person. Row level security applies. */
export async function createClient(): Promise<Db> {
  // Cookies first: reading them marks the page as per-request, so a build without keys never tries to prerender it.
  const store = await cookies();
  const { url, key } = publicEnv();
  return createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called while rendering a page, where cookies are read-only. The proxy refreshes them instead.
        }
      },
    },
  });
}

/** Server-only client with the secret key. Bypasses row level security: use it for the few privileged writes. */
export function createAdminClient(): Db {
  const { url } = publicEnv();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set.");
  return createSupabaseClient<Database>(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** The signed-in person, checked with Supabase. Null when signed out. Cached for the request. */
export const getUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
});

export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
  return data;
});

/** Signed in and through onboarding, or redirected to where they need to be. */
export async function requireOnboarded(): Promise<{ user: User; profile: Profile }> {
  const user = await requireUser();
  const profile = await getProfile();
  if (!profile || !profile.onboarded_at) redirect("/onboarding");
  return { user, profile };
}
