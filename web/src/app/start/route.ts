import { NextResponse, type NextRequest } from "next/server";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The landing page's box posts here. The text rides along in a short-lived cookie and becomes the
 * first message of the first permit chat. Signed in: straight to the app. Signed out: to onboarding,
 * which asks about the company first and has them create the account last.
 */
export async function GET(req: NextRequest) {
  const prompt = (req.nextUrl.searchParams.get("prompt") ?? "").trim().slice(0, 500);
  const { data } = await (await supabaseServer()).auth.getClaims();
  const url = req.nextUrl.clone();
  url.search = "";
  url.pathname = data?.claims ? "/permits" : "/onboarding";
  const res = NextResponse.redirect(url);
  if (prompt) res.cookies.set(FIRST_PROMPT_COOKIE, encodeURIComponent(prompt), { maxAge: 60 * 60 * 24, httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
