import "server-only";
import { isMissed, reminderStep } from "@/domain/reminders";
import { daysBetween } from "@/domain/reminders";
import { todayInFlorida } from "@/lib/dates";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { deadlineReminder } from "@/lib/email/templates";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sendSms, smsConfigured } from "@/lib/sms/send";
import { deadlineReminderSms } from "@/lib/sms/phone";

const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/**
 * The daily reminder run (spec C10, S5): for every open deadline due within a week, email each active
 * member of the company once per reminder step. Safe to run any number of times: each email has a
 * dedupe key, and deadlines past their date are marked missed. Returns a summary for the cron log.
 */
export async function runReminders(today = todayInFlorida()) {
  const admin = supabaseAdmin();
  const summary = { checked: 0, sent: 0, skipped: 0, failed: 0, missed: 0, emailConfigured: emailConfigured(), smsConfigured: smsConfigured() };

  const { data: deadlines, error } = await admin
    .from("deadlines")
    .select("id, company_id, job_id, kind, due_on, status, jobs(address_line, city)")
    .in("status", ["scheduled", "reminded"])
    .lte("due_on", new Date(Date.parse(`${today}T12:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10))
    .returns<{ id: string; company_id: string; job_id: string; kind: string; due_on: string; status: string; jobs: { address_line: string; city: string } | null }[]>();
  if (error) throw new Error(`Reading deadlines failed: ${error.message}`);

  const membersCache = new Map<string, { emails: string[]; phones: string[] }>();
  async function recipients(companyId: string) {
    if (membersCache.has(companyId)) return membersCache.get(companyId)!;
    const { data } = await admin.from("members").select("user_id, phone_e164, sms_opt_in").eq("company_id", companyId).eq("status", "active");
    const emails: string[] = [];
    for (const m of data ?? []) {
      const { data: u } = await admin.auth.admin.getUserById(m.user_id);
      if (u.user?.email) emails.push(u.user.email);
    }
    // Texts only to members who opted in themselves, each number once.
    const phones = [...new Set((data ?? []).filter((m) => m.sms_opt_in && m.phone_e164).map((m) => m.phone_e164 as string))];
    const r = { emails, phones };
    membersCache.set(companyId, r);
    return r;
  }

  for (const d of deadlines ?? []) {
    summary.checked++;
    const step = reminderStep(today, d.due_on);
    if (step !== null && (summary.emailConfigured || summary.smsConfigured)) {
      const address = d.jobs ? `${d.jobs.address_line}` : "your job";
      const daysLeft = daysBetween(today, d.due_on);
      const mail = deadlineReminder({ address, jobId: d.job_id, dueOn: d.due_on, daysLeft });
      const to = await recipients(d.company_id);
      let anySent = false;
      const tally = (r: string) => {
        if (r === "sent") {
          summary.sent++;
          anySent = true;
        } else if (r === "failed") summary.failed++;
        else summary.skipped++;
      };
      if (summary.emailConfigured) {
        for (const email of to.emails) tally(await sendEmail({ to: email, ...mail, template: "deadline_reminder", dedupeKey: `deadline:${d.id}:step:${step}:${email.toLowerCase()}`, companyId: d.company_id }));
      }
      if (summary.smsConfigured) {
        const body = deadlineReminderSms({ address, daysLeft, dueOn: d.due_on, url: `${site()}/jobs/${d.job_id}` });
        for (const phone of to.phones) tally(await sendSms({ to: phone, body, template: "deadline_reminder", dedupeKey: `deadline:${d.id}:step:${step}:sms:${phone}`, companyId: d.company_id }));
      }
      if (anySent) await admin.from("deadlines").update({ status: "reminded", reminded_at: new Date().toISOString() }).eq("id", d.id).in("status", ["scheduled", "reminded"]);
    }
    // Overdue reminders go out first (step -1), then the deadline is recorded as missed after 3 days.
    if (isMissed(today, d.due_on) && daysBetween(today, d.due_on) < -3) {
      await admin.from("deadlines").update({ status: "missed" }).eq("id", d.id).in("status", ["scheduled", "reminded"]);
      summary.missed++;
    }
  }
  return summary;
}
