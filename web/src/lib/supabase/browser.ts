"use client";

import { createBrowserClient } from "@supabase/ssr";

/**
 * Supabase client in the browser, acting as the signed-in user. Used only to upload files straight
 * to storage (row-level security limits uploads to the user's own company folder), so large PDFs
 * never pass through the app server.
 */
export function supabaseBrowser() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
