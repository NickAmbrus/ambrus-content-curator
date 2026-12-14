import { NextResponse, type NextRequest } from "next/server";
import { APP_URL } from "@/lib/env";
import { BACK_COOKIE, consentUrl, googleConfigured, newState, STATE_COOKIE } from "@/lib/google";
import { getUser } from "@/lib/supabase/server";

/** Start of "Import my YouTube subscriptions": send the signed-in person to Google's consent page. */
export async function GET(request: NextRequest) {
  if (!googleConfigured()) return NextResponse.redirect(`${APP_URL}/settings`);
  if (!(await getUser())) return NextResponse.redirect(`${APP_URL}/login`);
  const state = newState();
  const res = NextResponse.redirect(consentUrl(state));
  const cookie = { httpOnly: true, secure: APP_URL.startsWith("https://"), sameSite: "lax" as const, path: "/api/google", maxAge: 600 };
  res.cookies.set(STATE_COOKIE, state, cookie);
  const back = request.nextUrl.searchParams.get("back");
  // "playlists" starts the copy of the person's YouTube playlists. The other two start the subscription import.
  res.cookies.set(BACK_COOKIE, back === "onboarding" || back === "playlists" ? back : "settings", cookie);
  return res;
}
