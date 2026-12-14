import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/home", "/f", "/focus", "/search", "/v", "/y", "/c", "/settings", "/onboarding"];

/** Keeps the sign-in session fresh and keeps signed-out visitors out of the app pages. */
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const path = request.nextUrl.pathname;
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));

  const go = (to: string) => {
    const redirect = NextResponse.redirect(new URL(to, request.url));
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  };
  if (!user && isProtected) return go("/login");
  if (user && path === "/login") return go("/home");
  return response;
}

export const config = {
  matcher: ["/home/:path*", "/f/:path*", "/focus/:path*", "/search/:path*", "/v/:path*", "/y/:path*", "/c/:path*", "/settings/:path*", "/onboarding/:path*", "/login", "/api/usage", "/api/google/:path*", "/api/push/:path*"],
};
