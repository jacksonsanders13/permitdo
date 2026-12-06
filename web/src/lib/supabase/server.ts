import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { retryingFetch } from "./retry-fetch";

/** Supabase client acting as the signed-in user. Every query is subject to row-level security. */
export async function supabaseServer() {
  // Session checks read the clock (token expiry), so they must run at request time, never prerendered.
  await connection();
  const store = await cookies();
  // Cookies written during this request (e.g. the session from verifyOtp in a server action), so later
  // calls on the same client see them even if the request's cookie store doesn't reflect the write.
  const written = new Map<string, string>();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { fetch: retryingFetch },
    cookies: {
      getAll: () => {
        const merged = new Map(store.getAll().map((c) => [c.name, c.value]));
        written.forEach((value, name) => (value ? merged.set(name, value) : merged.delete(name)));
        return [...merged].map(([name, value]) => ({ name, value }));
      },
      setAll: (list) => {
        list.forEach(({ name, value }) => written.set(name, value));
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only; the proxy refreshes them.
        }
      },
    },
  });
}
