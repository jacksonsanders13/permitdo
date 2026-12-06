"use server";

import { cookies } from "next/headers";
import { failed, done, type ActionState } from "@/lib/action-state";
import { draftFromForm, encodeDraft, ONBOARDING_COOKIE, ONBOARDING_COOKIE_OPTIONS, setUpCompany } from "@/lib/onboarding";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The last onboarding step. Signed out (the usual case, coming from the landing page): keep the
 * answers and go create the account; /onboarding/finish sets up the company after. Signed in
 * without a company: set it up now. Contractor Pro goes on to Stripe checkout either way.
 */
export async function completeOnboarding(_: ActionState, f: FormData): Promise<ActionState> {
  const draft = draftFromForm(f);
  if (!draft) return failed("Enter your company's name.");
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    (await cookies()).set(ONBOARDING_COOKIE, encodeDraft(draft), ONBOARDING_COOKIE_OPTIONS);
    return done(undefined, "/signup?next=/onboarding/finish", true);
  }
  const to = await setUpCompany(supabase, draft);
  if (!to) return failed("Couldn't create the company. Try again.");
  // Full page load into the app layout (a client-side redirect across layouts stalls in Next 16 dev).
  return done(undefined, to, true);
}
