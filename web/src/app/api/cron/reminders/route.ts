import { NextResponse, type NextRequest } from "next/server";
import { runReminders } from "@/lib/reminders";

/**
 * Daily reminder run. Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET` (vercel.json);
 * anything without the secret is refused. Idempotent: calling it twice sends nothing twice.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const summary = await runReminders();
    return NextResponse.json({ ok: true, ...summary });
  } catch (e) {
    console.error("reminder run failed", e);
    return NextResponse.json({ ok: false, error: "reminder run failed" }, { status: 500 });
  }
}
