"use server";

import { cookies } from "next/headers";
import { done, failed, type ActionState } from "@/lib/action-state";
import { FIRST_ADDRESS_COOKIE } from "@/lib/first-address";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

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
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return failed(error.code === "invalid_credentials" ? "That email and password don't match. Try again, or create an account." : "Couldn't sign in. Try again in a moment.");
  }
  // Full page load into the app (moving from the sign-in layout into the app layout).
  return done(undefined, "/jobs", true);
}

/**
 * Create an account with email and password. Email verification is off for now (owner's call,
 * 2026-11-29): the account is created already confirmed with the server key, then signed in.
 */
export async function signUp(_: ActionState, formData: FormData): Promise<ActionState> {
  const { email, password } = credentials(formData);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return failed("Enter a valid email address.");
  if (password.length < MIN_PASSWORD) return failed(`Use a password of at least ${MIN_PASSWORD} characters.`);

  const { error: createError } = await supabaseAdmin().auth.admin.createUser({ email, password, email_confirm: true });
  if (createError) {
    const exists = createError.code === "email_exists" || /already/i.test(createError.message);
    return failed(exists ? "An account with that email already exists. Sign in instead." : createError.code === "weak_password" ? "Choose a stronger password." : "Couldn't create the account. Try again.");
  }
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return failed("Your account was created, but signing in failed. Try signing in.");
  // An address typed on the landing page rides along (through company setup) in a short-lived
  // cookie, so the first job starts with it filled in. Cleared when that job is created.
  const address = String(formData.get("address") ?? "").trim().slice(0, 200);
  if (address) (await cookies()).set(FIRST_ADDRESS_COOKIE, address, { maxAge: 60 * 60 * 24, httpOnly: true, sameSite: "lax", path: "/" });
  return done(undefined, "/jobs", true);
}

/** Is this provider switched on in Supabase? (signInWithOAuth builds a URL without checking.) */
async function providerEnabled(provider: "google"): Promise<boolean> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      cache: "no-store",
    });
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    return !!settings.external?.[provider];
  } catch {
    return true; // can't tell: let Supabase decide rather than blocking sign-in
  }
}

/** Google: Supabase hands back Google's sign-in page; the callback finishes the session. */
export async function signInWithProvider(): Promise<ActionState> {
  const provider = "google" as const;
  // Without this check, a provider that isn't switched on sends people to a raw JSON error page.
  if (!(await providerEnabled(provider))) {
    return failed("Google sign-in isn't switched on yet. Use email and password for now.");
  }
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${site()}/auth/callback` } });
  if (error || !data.url) {
    const name = "Google";
    return failed(/not enabled|unsupported provider/i.test(error?.message ?? "") ? `${name} sign-in isn't switched on yet. Use email and password for now.` : `Couldn't start ${name} sign-in. Try again.`);
  }
  return done(undefined, data.url, true);
}
