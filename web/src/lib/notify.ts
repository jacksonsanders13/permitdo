import "server-only";
import { kindLabel, statusInfo } from "@/domain/service";
import { sendEmail } from "@/lib/email/send";
import { jobUpdate, newJobAlert } from "@/lib/email/templates";
import { supabaseAdmin } from "@/lib/supabase/admin";

/*
 * Emails about jobs. Both are best effort: a mail outage never blocks a job, and without
 * RESEND_API_KEY they do nothing. Call them from after(), once the work is saved.
 */

/** Tells PermitDo a job (or an answer) came in. Goes to ADMIN_EMAIL. */
export async function notifyAdmin(jobId: string, what: "new" | "reply") {
  const to = process.env.ADMIN_EMAIL;
  if (!to) return;
  try {
    const { data: job } = await supabaseAdmin().from("service_jobs").select("id, kind, address, company_id, companies(name)").eq("id", jobId).maybeSingle<{ id: string; kind: string; address: string; company_id: string; companies: { name: string } | null }>();
    if (!job) return;
    await sendEmail({ to, template: "admin_job", dedupeKey: `admin:${what}:${jobId}:${Date.now()}`, companyId: job.company_id, ...newJobAlert({ jobId, what, title: `${kindLabel(job.kind)} at ${job.address}`, company: job.companies?.name ?? "" }) });
  } catch (e) {
    console.error("admin email failed", e instanceof Error ? e.message : e);
  }
}

/** Tells the contractor something changed. The email says there's news and links to it; details stay in the app. */
export async function notifyContractor(jobId: string, what: "status" | "message") {
  try {
    const db = supabaseAdmin();
    const { data: job } = await db.from("service_jobs").select("id, kind, address, status, company_id, created_by").eq("id", jobId).maybeSingle<{ id: string; kind: string; address: string; status: string; company_id: string; created_by: string | null }>();
    if (!job?.created_by) return;
    const { data } = await db.auth.admin.getUserById(job.created_by);
    if (!data.user?.email) return;
    const info = statusInfo(job.status);
    await sendEmail({
      to: data.user.email,
      template: "job_update",
      dedupeKey: `job:${what}:${jobId}:${Date.now()}`,
      companyId: job.company_id,
      ...jobUpdate({ jobId, title: `${kindLabel(job.kind)} at ${job.address}`, heading: what === "message" ? "You have a message" : info.label, line: what === "message" ? "PermitDo sent you a message about this job." : info.says }),
    });
  } catch (e) {
    console.error("contractor email failed", e instanceof Error ? e.message : e);
  }
}
