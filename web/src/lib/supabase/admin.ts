import "server-only";
import { createClient } from "@supabase/supabase-js";
import { retryingFetch } from "./retry-fetch";

/**
 * Service-role client. Bypasses row-level security. Used for server-only work: writing permit chats,
 * the server-only database functions (AI and permit claims, payments, rate limits, purges), the Stripe
 * webhook, sign-up and account deletion. The rule for every use: the company or user it acts on comes
 * from the session (requireCompany or getUser), or from Stripe's signed webhook, never from the
 * request. Never import this from client code.
 */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) {
    throw new Error("SUPABASE_SECRET_KEY is not set. Add it to web/.env.local (see .env.example).");
  }
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    global: { fetch: retryingFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
