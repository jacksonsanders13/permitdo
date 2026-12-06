import "server-only";
import { headers } from "next/headers";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Attempt limits for sign-in, sign-up, password resets and the chat, counted in the database
 * (rate_limit_hit) so they hold across serverless instances. Each check records one attempt.
 * If the check itself fails (database unreachable), the attempt is allowed: a limiter outage
 * shouldn't lock every contractor out.
 */
export async function allowed(key: string, windowSeconds: number, max: number): Promise<boolean> {
  const admin = supabaseAdmin();
  // Now and then, clear attempts older than a day (they hold IPs and emails; the privacy policy says a day).
  if (Math.random() < 0.02) {
    const { error: sweepError } = await admin.from("rate_hits").delete().lt("at", new Date(Date.now() - 86_400_000).toISOString());
    if (sweepError) console.error("rate limit sweep failed", sweepError.message);
  }
  const { data, error } = await admin.rpc("rate_limit_hit", { p_key: key.slice(0, 300), p_window_seconds: windowSeconds, p_max: max });
  if (error) {
    console.error("rate limit check failed", error.message);
    return true;
  }
  return data === true;
}

/** All of the given limits must allow it. Every one is counted, so a blocked key keeps counting. */
export async function allowedAll(checks: [key: string, windowSeconds: number, max: number][]): Promise<boolean> {
  const results = await Promise.all(checks.map(([k, w, m]) => allowed(k, w, m)));
  return results.every(Boolean);
}

/** The visitor's IP address, as Vercel reports it. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim().slice(0, 64);
}

export const TOO_MANY = "Too many tries. Wait a few minutes, then try again.";
