import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { APP_URL } from "./env";

/* "Import my YouTube subscriptions". The app asks Google for one permission, reading the
   person's YouTube account, uses it once to read the subscription list, and hands it back. */

export const GOOGLE_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
export const STATE_COOKIE = "g_state";
export const BACK_COOKIE = "g_back";

/** True when this copy of the app has its own Google sign-in keys. */
export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function redirectUri(): string {
  return `${APP_URL}/api/google/callback`;
}

export function newState(): string {
  return randomBytes(24).toString("base64url");
}

/** Compare the state Google sent back with the one in the cookie, in constant time. */
export function sameState(a: string | undefined | null, b: string | undefined | null): boolean {
  if (!a || !b) return false;
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Google's consent page for this app. */
export function consentUrl(state: string, clientId = process.env.GOOGLE_CLIENT_ID ?? ""): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_SCOPE);
  url.searchParams.set("access_type", "online");
  url.searchParams.set("include_granted_scopes", "false");
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("state", state);
  return url.toString();
}

/** Where the person is sent after the import: only the two pages that have the button. */
export function backPath(back: string | undefined | null): string {
  if (back === "playlists") return "/playlists";
  return back === "onboarding" ? "/onboarding?step=1" : "/settings";
}
export function withResult(path: string, params: Record<string, string | number>): string {
  const [base, hash] = path.split("#");
  const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  return `${base}${base.includes("?") ? "&" : "?"}${query}${hash ? `#${hash}` : ""}`;
}

/** Swap the one-time code for a short-lived access token. Null when Google refuses or the permission was not given. */
export async function exchangeCode(code: string): Promise<string | null> {
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID ?? "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        redirect_uri: redirectUri(),
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { access_token?: string; scope?: string } | null;
    if (!res.ok || !body?.access_token) return null;
    if (!String(body.scope ?? "").split(" ").includes(GOOGLE_SCOPE)) {
      await revokeToken(body.access_token);
      return null;
    }
    return body.access_token;
  } catch {
    return null;
  }
}

/** Hand the permission back to Google. The app keeps nothing. */
export async function revokeToken(token: string): Promise<void> {
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
  } catch {
    /* the token expires by itself within the hour */
  }
}

/** True when the import button should be shown: keys are set and the switch in `app_config` is on. */
export async function googleImportOn(): Promise<boolean> {
  if (!googleConfigured()) return false;
  try {
    const { createAdminClient } = await import("./supabase/server");
    const { data } = await createAdminClient().from("app_config").select("value").eq("key", "google_import_enabled").maybeSingle();
    return data?.value === true;
  } catch {
    return false;
  }
}
