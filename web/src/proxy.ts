import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { retryingFetch } from "@/lib/supabase/retry-fetch";

// Refreshes the Supabase session cookie on every request and sends signed-out visitors to /login.
// This is a convenience only: the database enforces access with row-level security regardless.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { fetch: retryingFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  // /api routes (cron, Stripe webhook) authenticate themselves with their own secrets.
  const isPublic =
    path === "/" ||
    ["/login", "/signup", "/auth", "/api/", "/terms", "/privacy", "/pricing", "/reset-password", "/start", "/onboarding"].some((p) => path.startsWith(p));
  // Signed-in contractors skip the landing page and go straight to their jobs.
  if (data?.claims && path === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/permits";
    return NextResponse.redirect(url);
  }
  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    // Come back after signing in (e.g. an invite link opened while signed out). Same-site paths only.
    if (path !== "/permits") url.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Static assets, crawler files, link-preview images and the health check skip the session lookup.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|opengraph-image|apple-icon|api/health|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
