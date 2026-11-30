import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { SendStatus } from "@/lib/email/send";

/**
 * Sends one text message through Twilio, exactly once per `dedupeKey`, logged in email_sends with
 * channel 'sms'. Only for members who opted in themselves (members.sms_opt_in). Twilio's own STOP
 * handling blocks numbers that replied STOP; when it refuses one (error 21610) the member's opt-in is
 * turned off here too, so the settings page tells the truth.
 *
 * Needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and either TWILIO_MESSAGING_SERVICE_SID (preferred:
 * it carries the A2P 10DLC registration) or TWILIO_FROM.
 */
export const smsConfigured = () => !!process.env.TWILIO_ACCOUNT_SID && !!process.env.TWILIO_AUTH_TOKEN && !!(process.env.TWILIO_MESSAGING_SERVICE_SID || process.env.TWILIO_FROM);

export async function sendSms(msg: { to: string; body: string; template: string; dedupeKey: string; companyId?: string | null }): Promise<SendStatus> {
  if (!smsConfigured()) return "unconfigured";
  const admin = supabaseAdmin();
  const { data: existing } = await admin.from("email_sends").select("id, status").eq("dedupe_key", msg.dedupeKey).maybeSingle();
  if (existing?.status === "sent") return "duplicate";
  if (!existing) {
    const { error } = await admin.from("email_sends").insert({ company_id: msg.companyId ?? null, dedupe_key: msg.dedupeKey, to_email: msg.to, template: msg.template, status: "failed", error: "pending", channel: "sms" });
    if (error?.code === "23505") return "duplicate";
    if (error) return "failed";
  }

  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const form = new URLSearchParams({ To: msg.to, Body: msg.body });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) form.set("MessagingServiceSid", process.env.TWILIO_MESSAGING_SERVICE_SID);
  else form.set("From", process.env.TWILIO_FROM!);
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => ({}))) as { sid?: string; code?: number; message?: string };
    if (!res.ok) {
      await admin.from("email_sends").update({ status: "failed", error: `${body.code ?? res.status}: ${body.message ?? "error"}`.slice(0, 500) }).eq("dedupe_key", msg.dedupeKey);
      if (body.code === 21610) await admin.from("members").update({ sms_opt_in: false, sms_opt_in_at: null }).eq("phone_e164", msg.to);
      return "failed";
    }
    await admin.from("email_sends").update({ status: "sent", provider_id: body.sid ?? null, error: null }).eq("dedupe_key", msg.dedupeKey);
    return "sent";
  } catch (e) {
    await admin.from("email_sends").update({ status: "failed", error: String(e).slice(0, 500) }).eq("dedupe_key", msg.dedupeKey);
    return "failed";
  }
}
