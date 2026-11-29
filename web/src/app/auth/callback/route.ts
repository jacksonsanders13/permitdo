import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/next-path";
import { supabaseServer } from "@/lib/supabase/server";

// Email links (confirm sign-up, reset password) and Google sign-in land here with a one-time ?code=,
// which is exchanged for a session cookie. ?next= says where to go after (same-site paths only).
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNext(request.nextUrl.searchParams.get("next"), "/");
  const to = request.nextUrl.clone();
  to.search = "";
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, request.nextUrl.origin));
    }
  }
  to.pathname = "/login";
  to.searchParams.set("error", "link_expired_or_used");
  return NextResponse.redirect(to);
}
