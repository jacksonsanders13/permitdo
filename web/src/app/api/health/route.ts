import { connection, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * For an uptime monitor (UptimeRobot, Better Stack, Vercel checks): 200 when the app can reach the
 * database, 503 when it can't.
 */
export async function GET() {
  await connection(); // checked on every request, never prerendered at build
  let database = false;
  try {
    const { error } = await supabaseAdmin().from("jurisdictions").select("id", { head: true, count: "exact" }).limit(1);
    database = !error;
  } catch {
    database = false;
  }
  // Which services are configured is deliberately not said here: it's public.
  const body = { ok: database, database };
  return NextResponse.json(body, { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
