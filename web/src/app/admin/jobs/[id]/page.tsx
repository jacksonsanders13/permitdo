import Link from "next/link";
import { notFound } from "next/navigation";
import { fmtDate, fmtDay, fmtDayTime, JobStatusMark, Thread } from "@/components/job-status";
import { SitePlan } from "@/components/site-plan";
import { buttonVariants } from "@/components/ui/button";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { VerdictBadge } from "@/components/ui/badge";
import { licenseLabel } from "@/domain/company-profile";
import { canCancel, canPrep, isBillable, kindLabel } from "@/domain/service";
import { requireAdmin, type AdminJob } from "@/lib/admin";
import { todayLocal } from "@/lib/dates";
import { latestPlan } from "@/lib/service";
import { AdminShell } from "../../admin-shell";
import { MessageForm, NoteForm, UpdateForm } from "../admin-forms";

export const metadata = { title: "Admin job" };
export const instant = false;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex justify-between gap-4"><dt className="shrink-0 text-ink-2">{label}</dt><dd className="min-w-0 text-right break-words">{children}</dd></div>;
}
const Missing = ({ children }: { children: React.ReactNode }) => <span className="font-semibold text-eng-ink">{children}</span>;

export default async function AdminJobPage({ params }: PageProps<"/admin/jobs/[id]">) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data, error } = await supabase.rpc("admin_job", { p_job: id });
  if (error) throw new Error(`Loading the job failed: ${error.message}`);
  if (!data) notFound();
  const { job, company, license, authorization, paid, messages, notes, events, request } = data as AdminJob;
  const plan = latestPlan(request);
  const stuck = canPrep(job.kind) && (!request || request.state.step === "stopped");
  const expired = !!license && license.expires_on < todayLocal();
  const office = [company.address_line, [company.city, company.state, company.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <AdminShell>
      <div className="flex flex-col gap-6">
        <div>
          <Link href="/admin" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline hover:text-ink-2">Queue</Link>
          <h1 className="display text-[36px] text-balance sm:text-[44px]">{job.address}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px]">
            <span className="text-ink-2">{kindLabel(job.kind)} for {company.name}</span>
            <JobStatusMark status={job.status} admin />
          </div>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex min-w-0 flex-col gap-6">
            <Panel label="Messages">
              <PanelHeader title="Messages" />
              <div className="flex flex-col gap-6 px-5 pb-6">
                <Thread mine="permitdo" them={company.name} messages={[{ id: 0, author: "contractor", body: job.description, created_at: job.created_at }, ...messages]} />
                <MessageForm jobId={job.id} canAsk={canCancel(job.status)} />
              </div>
            </Panel>

            {plan ? (
              <Panel label="What PermitDo prepared">
                <PanelHeader title="What PermitDo prepared" action={request?.status === "ready" ? <a href={`/admin/jobs/${job.id}/package`} target="_blank" rel="noopener" className={buttonVariants({ intent: "secondary", size: "sm" })}>Open the package</a> : <span className="text-sm text-ink-2">Waiting on their OK</span>} />
                <div className="grid gap-6 px-5 pb-6 xl:grid-cols-[minmax(0,1fr)_280px]">
                  <SitePlan model={plan.model} className="h-auto max-h-[560px] w-full" />
                  <ul className="flex flex-col gap-4 text-sm">
                    {plan.findings.map((f) => (
                      <li key={f.message}>
                        <VerdictBadge outcome={f.level === "pass" ? "pass" : f.level === "fail" ? "fail" : "warn"} />
                        <p className="mt-0.5">{f.message}</p>
                        <p className="text-ink-2">{f.cite}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </Panel>
            ) : stuck ? (
              <Panel label="What PermitDo prepared">
                <PanelHeader title="Needs you" />
                <p className="max-w-xl px-5 pb-6 text-[15px] text-ink-2">PermitDo couldn&apos;t prepare this one by itself{request ? ". It stopped with this:" : ", so it's yours from the start."}</p>
                {request ? <p className="-mt-3 px-5 pb-6 text-[15px]">{request.messages.at(-1)?.text}</p> : null}
              </Panel>
            ) : null}

            <Panel label="Notes">
              <PanelHeader title="Notes" />
              <div className="flex flex-col gap-5 px-5 pb-6">
                {notes.map((n) => (
                  <div key={n.id}><p className="text-[15px] whitespace-pre-wrap">{n.body}</p><p className="text-sm text-ink-2">{fmtDayTime(n.created_at)}</p></div>
                ))}
                <NoteForm jobId={job.id} />
              </div>
            </Panel>
          </div>

          <aside className="flex flex-col gap-6">
            <Panel label="Update">
              <PanelHeader title="Update" />
              <div className="px-5 pb-6"><UpdateForm key={job.updated_at} job={job} authorized={!!authorization} /></div>
            </Panel>
            <Panel label="For the application">
              <PanelHeader title="For the application" />
              <dl className="flex flex-col gap-3 px-5 pb-6 text-[15px]">
                <Row label="Permission">{authorization ? `${authorization.signed_name}, ${fmtDay(authorization.signed_at)}` : <Missing>Not signed</Missing>}</Row>
                <Row label="License">{license ? <>{licenseLabel(license.license_type)} {license.number}</> : <Missing>Missing</Missing>}</Row>
                {license ? <Row label="Expires">{expired ? <Missing>Expired {fmtDate(license.expires_on)}</Missing> : fmtDate(license.expires_on)}</Row> : null}
                <Row label="Holder">{company.qualifier_name || <Missing>Missing</Missing>}</Row>
                <Row label="Office">{office || <Missing>Missing</Missing>}</Row>
                <Row label="Phone">{company.phone ? <a href={`tel:${company.phone}`} className="underline">{company.phone}</a> : <Missing>Missing</Missing>}</Row>
                <Row label="Email">{company.email || <Missing>Missing</Missing>}</Row>
                {isBillable(job.status) ? <Row label="Payment">{paid ? "Paid" : <Missing>Not paid</Missing>}</Row> : null}
              </dl>
            </Panel>
            <Panel label="History">
              <PanelHeader title="History" />
              <ol className="flex flex-col gap-3 px-5 pb-6">
                {[...events].reverse().map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-4"><JobStatusMark status={e.status} admin /><span className="num text-sm text-ink-2">{fmtDayTime(e.created_at)}</span></li>
                ))}
              </ol>
            </Panel>
          </aside>
        </div>
      </div>
    </AdminShell>
  );
}
