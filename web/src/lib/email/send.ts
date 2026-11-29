import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Sends one email through Resend, exactly once per `dedupeKey` (a reminder job that runs twice, or a
 * retried request, never sends twice). Without RESEND_API_KEY nothing is sent and nothing is logged,
 * so queued reminders go out once email is set up.
 */
export type SendStatus = "sent" | "duplicate" | "failed" | "unconfigured";

export const emailConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

export async function sendEmail(msg: {
  to: string;
  subject: string;
  html: string;
  text: string;
  template: string;
  dedupeKey: string;
  companyId?: string | null;
  replyTo?: string;
}): Promise<SendStatus> {
  if (!emailConfigured()) return "unconfigured";
  const admin = supabaseAdmin();

  // Claim the key first. A unique violation means another run already claimed or sent it.
  const { data: existing } = await admin.from("email_sends").select("id, status").eq("dedupe_key", msg.dedupeKey).maybeSingle();
  if (existing?.status === "sent") return "duplicate";
  if (!existing) {
    const { error } = await admin.from("email_sends").insert({ company_id: msg.companyId ?? null, dedupe_key: msg.dedupeKey, to_email: msg.to, template: msg.template, status: "failed", error: "pending" });
    if (error?.code === "23505") return "duplicate";
    if (error) return "failed";
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": msg.dedupeKey.slice(0, 256) },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text, reply_to: msg.replyTo }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      await admin.from("email_sends").update({ status: "failed", error: (body.message ?? `HTTP ${res.status}`).slice(0, 500) }).eq("dedupe_key", msg.dedupeKey);
      return "failed";
    }
    await admin.from("email_sends").update({ status: "sent", provider_id: body.id ?? null, error: null }).eq("dedupe_key", msg.dedupeKey);
    return "sent";
  } catch (e) {
    await admin.from("email_sends").update({ status: "failed", error: String(e).slice(0, 500) }).eq("dedupe_key", msg.dedupeKey);
    return "failed";
  }
}
