import "server-only";
import { createClient } from "@supabase/supabase-js";
import { retryingFetch } from "./retry-fetch";

/**
 * Service-role client. Bypasses row-level security, so it is used for exactly one thing:
 * calling record_check_run after the server has run the rules engine on facts it read
 * AS THE USER (which proves the user can see the job). Never import this from client code.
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
