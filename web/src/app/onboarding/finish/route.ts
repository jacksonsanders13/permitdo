import { NextResponse, type NextRequest } from "next/server";
import { decodeDraft, ONBOARDING_COOKIE, setUpCompany } from "@/lib/onboarding";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Where sign-up lands after onboarding: turns the saved answers into the company, then on to Stripe
 * checkout (Contractor Pro) or the first permit. Safe to hit twice: an existing company is kept.
 */
export async function GET(req: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, req.nextUrl.origin));
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return to("/signup?next=/onboarding/finish");

  const draft = decodeDraft(req.cookies.get(ONBOARDING_COOKIE)?.value);
  const { data: member } = await supabase.from("members").select("id").eq("user_id", data.claims.sub).eq("status", "active").limit(1).maybeSingle();
  // No saved answers (cookie expired, other browser): the app sends company-less users to /onboarding.
  let dest = "/permits";
  if (draft && !member) dest = (await setUpCompany(supabase, draft)) ?? "/onboarding";
  const res = to(dest);
  res.cookies.delete(ONBOARDING_COOKIE);
  return res;
}
