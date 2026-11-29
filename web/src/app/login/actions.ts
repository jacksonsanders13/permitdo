"use server";

import { done, failed, type ActionState } from "@/lib/action-state";
import { devLoginEnabled } from "@/lib/dev-login";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

export async function sendMagicLink(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return failed("Enter your email.");
  const supabase = await supabaseServer();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${site}/auth/callback` } });
  if (error) return failed(error.code === "over_email_send_rate_limit" ? "Too many sign-in emails. Wait a few minutes and try again." : "Couldn't send the email. Check the address and try again.");
  return done(`Sign-in link sent to ${email}`);
}

/**
 * Dev only: mint a one-time token server-side and redeem it immediately, so no email is sent.
 * Creates the user if needed. Refuses unless devLoginEnabled().
 */
export async function devSignIn(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!devLoginEnabled()) return failed("Developer sign-in is turned off.");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) return failed("Enter your email.");

  const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) {
    console.error("[devSignIn] generateLink failed:", error?.name, error?.message, (error as { status?: number })?.status);
    return failed("Couldn't start the sign-in.");
  }

  const supabase = await supabaseServer();
  // A brand-new user gets a "signup" token, an existing one a "magiclink" token; Supabase says which.
  const type = data.properties.verification_type === "signup" ? "signup" : "magiclink";
  const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: data.properties.hashed_token, type });
  if (verifyError) return failed("Couldn't finish the sign-in.");
  // Full page load into the app (not redirect()): ActionForm wraps the action, and a server-side
  // redirect inside a wrapped action didn't reliably navigate (found by the e2e audit).
  return done(undefined, "/", true);
}
