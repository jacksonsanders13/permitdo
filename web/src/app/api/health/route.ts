import { connection, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * For an uptime monitor (UptimeRobot, Better Stack, Vercel checks): 200 when the app can reach the
 * database, 503 when it can't. Says which optional services are configured, never their values.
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
  const body = {
    ok: database,
    database,
    configured: {
      ai: !!process.env.ANTHROPIC_API_KEY,
      email: !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM,
      sms: !!process.env.TWILIO_ACCOUNT_SID && !!process.env.TWILIO_AUTH_TOKEN,
      billing: !!process.env.STRIPE_SECRET_KEY,
      cron: !!process.env.CRON_SECRET,
    },
  };
  return NextResponse.json(body, { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
