/** Public address of the app without a trailing slash. */
export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

/** False on a machine with no Supabase settings. The landing page and the demo still work then. */
export function hasSupabase(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

/** Where "Support this project" leads. Empty hides every such link. Only https addresses are accepted. */
export const DONATE_URL = /^https:\/\/[^\s"'<>]+$/.test(process.env.NEXT_PUBLIC_DONATE_URL ?? "") ? (process.env.NEXT_PUBLIC_DONATE_URL as string) : "";
