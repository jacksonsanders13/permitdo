import { NextResponse, type NextRequest } from "next/server";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The landing page's box posts here. Signed in: straight to a new permit chat with the text as the
 * first message. Signed out: to sign-up, which carries the text through onboarding.
 */
export async function GET(req: NextRequest) {
  const prompt = (req.nextUrl.searchParams.get("prompt") ?? "").trim().slice(0, 500);
  const { data } = await (await supabaseServer()).auth.getClaims();
  const url = req.nextUrl.clone();
  url.search = "";
  if (data?.claims) {
    url.pathname = "/permits";
    const res = NextResponse.redirect(url);
    if (prompt) res.cookies.set(FIRST_PROMPT_COOKIE, encodeURIComponent(prompt), { maxAge: 60 * 60, httpOnly: true, sameSite: "lax", path: "/" });
    return res;
  }
  url.pathname = "/signup";
  if (prompt) url.searchParams.set("prompt", prompt);
  return NextResponse.redirect(url);
}
