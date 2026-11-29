"use server";

import { redirect } from "next/navigation";
import { devLoginEnabled } from "@/lib/dev-login";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

export async function sendMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/login?error=missing_email");
  const supabase = await supabaseServer();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${site}/auth/callback` } });
  if (error) redirect(`/login?error=${encodeURIComponent(error.code ?? "send_failed")}`);
  redirect("/login?sent=1");
}

/**
 * Dev only: mint a one-time magic-link token server-side and redeem it immediately, so no email
 * is sent. Creates the user if needed. Refuses unless devLoginEnabled().
 */
export async function devSignIn(formData: FormData) {
  if (!devLoginEnabled()) redirect("/login?error=dev_login_disabled");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!email) redirect("/login?error=missing_email");

  const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) redirect(`/login?error=${encodeURIComponent(error?.code ?? "dev_link_failed")}`);

  const supabase = await supabaseServer();
  // A brand-new user gets a "signup" token, an existing one a "magiclink" token; Supabase says which.
  const type = data.properties.verification_type === "signup" ? "signup" : "magiclink";
  const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: data.properties.hashed_token, type });
  if (verifyError) redirect(`/login?error=${encodeURIComponent(verifyError.code ?? "dev_verify_failed")}`);
  redirect("/");
}
