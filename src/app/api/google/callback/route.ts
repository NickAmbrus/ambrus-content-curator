import { NextResponse, type NextRequest } from "next/server";
import { APP_URL } from "@/lib/env";
import { BACK_COOKIE, backPath, exchangeCode, googleConfigured, revokeToken, sameState, STATE_COOKIE, withResult } from "@/lib/google";
import { createClient } from "@/lib/supabase/server";

interface ImportAnswer {
  ok?: boolean;
  reason?: string;
  found?: number;
  added?: number;
  already?: number;
  over_limit?: number;
  missed?: number;
}

/** Google sends the person back here. Read the subscriptions once, follow the channels, hand the permission back. */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const back = backPath(request.cookies.get(BACK_COOKIE)?.value);
  const done = (params: Record<string, string | number>) => {
    const res = NextResponse.redirect(`${APP_URL}${withResult(back, params)}`);
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/google" });
    res.cookies.delete({ name: BACK_COOKIE, path: "/api/google" });
    return res;
  };

  if (!googleConfigured()) return done({ err: "google_failed" });
  if (!sameState(sp.get("state"), request.cookies.get(STATE_COOKIE)?.value)) return done({ err: "google_failed" });
  if (sp.get("error")) return done({ err: "google_denied" });
  const code = sp.get("code");
  if (!code) return done({ err: "google_failed" });

  const supabase = await createClient();
  const { data: session } = await supabase.auth.getSession();
  const appToken = session.session?.access_token;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!appToken || !base) return NextResponse.redirect(`${APP_URL}/login`);

  const googleToken = await exchangeCode(code);
  if (!googleToken) return done({ err: "google_denied" });

  let answer: ImportAnswer | null = null;
  try {
    const res = await fetch(`${base}/functions/v1/import-subscriptions`, {
      method: "POST",
      headers: { authorization: `Bearer ${appToken}`, "content-type": "application/json" },
      body: JSON.stringify({ google_token: googleToken }),
      signal: AbortSignal.timeout(50_000),
      cache: "no-store",
    });
    answer = (await res.json().catch(() => null)) as ImportAnswer | null;
  } catch {
    answer = null;
  } finally {
    await revokeToken(googleToken);
  }

  if (!answer?.ok) {
    const reason = answer?.reason;
    return done({ err: reason === "limit" ? "google_limit" : reason === "quota" ? "google_quota" : reason === "off" ? "google_off" : "google_failed" });
  }
  return done({ ok: "imported", n: answer.added ?? 0, had: answer.already ?? 0, over: answer.over_limit ?? 0, missed: answer.missed ?? 0 });
}

export const maxDuration = 60;
