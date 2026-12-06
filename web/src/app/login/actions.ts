"use server";

import { cookies } from "next/headers";
import { done, failed, type ActionState } from "@/lib/action-state";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/next-path";
import { allowed, allowedAll, clientIp, TOO_MANY } from "@/lib/rate-limit";

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const MIN_PASSWORD = 8;

function credentials(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: String(formData.get("password") ?? ""),
  };
}

export async function signIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const { email, password } = credentials(formData);
  if (!email || !password) return failed("Enter your email and password.");
  const ip = await clientIp();
  if (!(await allowedAll([[`signin:ip:${ip}`, 600, 30], [`signin:email:${email}`, 600, 10]]))) return failed(TOO_MANY);
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return failed(error.code === "invalid_credentials" ? "That email and password don't match. Try again, or create an account." : "Couldn't sign in. Try again in a moment.");
  }
  // Full page load into the app (moving from the sign-in layout into the app layout).
  return done(undefined, safeNext(formData.get("next")), true);
}

/**
 * Create an account with email and password.
 * REQUIRE_EMAIL_VERIFICATION=true (production): Supabase emails a confirmation link, and the account
 * can't sign in until it's clicked. Otherwise (owner's call for the pilot, 2026-11-29) the account is
 * created already confirmed with the server key, then signed in.
 */
export async function signUp(_: ActionState, formData: FormData): Promise<ActionState> {
  const { email, password } = credentials(formData);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return failed("Enter a valid email address.");
  if (password.length < MIN_PASSWORD) return failed(`Use a password of at least ${MIN_PASSWORD} characters.`);
  // A few accounts an hour from one address is plenty for a real office; it stops scripted sign-ups.
  const ip = await clientIp();
  if (!(await allowedAll([[`signup:ip:${ip}`, 3600, 5], [`signup:ip-day:${ip}`, 86400, 15]]))) return failed(TOO_MANY);
  const next = safeNext(formData.get("next"));
  const prompt = String(formData.get("prompt") ?? "").trim().slice(0, 500);
  if (prompt) (await cookies()).set(FIRST_PROMPT_COOKIE, encodeURIComponent(prompt), { maxAge: 60 * 60 * 24, httpOnly: true, sameSite: "lax", path: "/" });

  if (process.env.REQUIRE_EMAIL_VERIFICATION === "true") {
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${site()}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) return failed(error.code === "weak_password" ? "Choose a stronger password." : error.code === "over_email_send_rate_limit" ? "Too many sign-ups just now. Try again in a minute." : "Couldn't create the account. Try again.");
    // Supabase returns a user with no identities when the email is already registered (it doesn't say so, to avoid leaking accounts).
    if (data.user && data.user.identities?.length === 0) return failed("An account with that email already exists. Sign in instead.");
    return done(`Check ${email} for a confirmation link, then come back here.`);
  }

  const { error: createError } = await supabaseAdmin().auth.admin.createUser({ email, password, email_confirm: true });
  if (createError) {
    const exists = createError.code === "email_exists" || /already/i.test(createError.message);
    return failed(exists ? "An account with that email already exists. Sign in instead." : createError.code === "weak_password" ? "Choose a stronger password." : "Couldn't create the account. Try again.");
  }
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return failed("Your account was created, but signing in failed. Try signing in.");
  // (An address typed on the landing page rides along in a short-lived cookie, set above, so the
  // first job starts with it filled in. Cleared when that job is created.)
  return done(undefined, next, true);
}

/** Email a password-reset link. Always answers the same way, so it never reveals which emails have accounts. */
export async function requestPasswordReset(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return failed("Enter a valid email address.");
  const ip = await clientIp();
  if (!(await allowedAll([[`reset:ip:${ip}`, 3600, 10], [`reset:email:${email}`, 3600, 3]]))) return failed(TOO_MANY);
  const supabase = await supabaseServer();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${site()}/auth/callback?next=${encodeURIComponent("/reset-password/update")}` });
  return done(`If ${email} has an account, a reset link is on its way. It works for one hour. If it isn't in your inbox, check your spam folder.`);
}

/**
 * Set a new password. The reset email links to /reset-password/update?token_hash=…, and the token is
 * checked here, on submit, rather than when the link opens: it works in any browser (not only the one
 * that asked for the reset), and email scanners that open links can't use it up first.
 * The token is required: a signed-in browser alone can't set a new password here (that's Settings,
 * which asks for the current one).
 */
export async function updatePassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return failed(`Use a password of at least ${MIN_PASSWORD} characters.`);
  const tokenHash = String(formData.get("token_hash") ?? "").slice(0, 200);
  if (!tokenHash) return failed("Open the reset link from your email to set a new password, or change it in Settings.");
  if (!(await allowed(`reset-update:ip:${await clientIp()}`, 600, 10))) return failed(TOO_MANY);
  const supabase = await supabaseServer();
  const { error: verifyError } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
  if (verifyError) return failed("That reset link has expired or was already used. Ask for a new one.");
  const { error } = await supabase.auth.updateUser({ password });  if (error) return failed(error.code === "same_password" ? "Choose a password you haven't used here before." : error.code === "weak_password" ? "Choose a stronger password." : "That reset link has expired. Ask for a new one.");
  return done("Password updated", "/permits", true);
}

/**
 * Is this provider switched on in Supabase? (signInWithOAuth builds a URL without checking.)
 * null = couldn't find out (network): say so, rather than sending someone to a raw error page.
 */
type Provider = "google" | "apple";
const PROVIDER_NAME: Record<Provider, string> = { google: "Google", apple: "Apple" };

async function providerEnabled(provider: Provider): Promise<boolean | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const settings = (await res.json()) as { external?: Record<string, boolean> };
      return !!settings.external?.[provider];
    } catch {
      // try once more
    }
  }
  return null;
}

/** Google or Apple: Supabase hands back the provider's sign-in page; the callback finishes the session. */
export async function signInWithProvider(_: ActionState, formData: FormData): Promise<ActionState> {
  const provider: Provider = formData.get("provider") === "apple" ? "apple" : "google";
  const name = PROVIDER_NAME[provider];
  // Without this check, a provider that isn't switched on sends people to a raw JSON error page.
  const enabled = await providerEnabled(provider);
  if (enabled === null) return failed(`Couldn't reach ${name} sign-in. Check your connection and try again.`);
  if (!enabled) return failed(`${name} sign-in isn't switched on yet. Use email and password for now.`);
  const supabase = await supabaseServer();
  const next = formData.get("next") ? safeNext(formData.get("next")) : null;
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${site()}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}` } });
  if (error || !data.url) {
    return failed(/not enabled|unsupported provider/i.test(error?.message ?? "") ? `${name} sign-in isn't switched on yet. Use email and password for now.` : `Couldn't start ${name} sign-in. Try again.`);
  }
  return done(undefined, data.url, true);
}
