import { NextResponse, type NextRequest } from "next/server";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The landing page's box posts here. The text rides along in a short-lived cookie and becomes the
 * first message of the first permit chat. Signed in: straight to the app. Signed out: to onboarding,
 * which asks about the company first and has them create the account last.
 *
 * Only a POST from this site carries a prompt, so a link on another site can't make a signed-in
 * contractor's browser send a message as them.
 */
export async function POST(req: NextRequest) {
  const sameSite = req.headers.get("origin") === req.nextUrl.origin || req.headers.get("sec-fetch-site") === "same-origin";
  const form = await req.formData().catch(() => null);
  const prompt = sameSite ? String(form?.get("prompt") ?? "").trim().slice(0, 500) : "";
  return go(req, prompt);
}

/** A plain visit (an old link, a bookmark) just goes on to the app or onboarding. */
export async function GET(req: NextRequest) {
  return go(req, "");
}

async function go(req: NextRequest, prompt: string) {
  const { data } = await (await supabaseServer()).auth.getClaims();
  const url = req.nextUrl.clone();
  url.search = "";
  url.pathname = data?.claims ? "/permits" : "/onboarding";
  const res = NextResponse.redirect(url, 303);
  if (prompt) res.cookies.set(FIRST_PROMPT_COOKIE, encodeURIComponent(prompt), { maxAge: 60 * 60 * 24, httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
