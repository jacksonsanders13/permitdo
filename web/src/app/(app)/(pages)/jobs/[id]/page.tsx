import Link from "next/link";
import { notFound } from "next/navigation";
import { fmtDate, fmtDay, JobStatusMark, Thread } from "@/components/job-status";
import { SitePlan } from "@/components/site-plan";
import { buttonVariants } from "@/components/ui/button";
import { Notice, Panel, PanelHeader } from "@/components/ui/panel";
import { canCancel, FILING_PRICE, isBillable, isClosed, kindLabel, money, statusInfo } from "@/domain/service";
import { requireCompany } from "@/lib/company";
import { latestPlan, loadJob } from "@/lib/service";
import { CancelJobForm, PayForm, ReplyForm } from "../job-forms";

export const metadata = { title: "Job" };
export const instant = false;

export default async function JobPage({ params, searchParams }: PageProps<"/jobs/[id]">) {
  const [{ id }, { paid: justPaid }] = await Promise.all([params, searchParams]);
  const { supabase, companyId } = await requireCompany();
  const found = await loadJob(supabase, companyId, id);
  if (!found) notFound();
  const { job, messages, events, request, paid } = found;
  const info = statusInfo(job.status);
  const plan = latestPlan(request);
  const facts = [
    job.jurisdiction && ["Permit office", job.jurisdiction],
    job.permit_number && ["Permit number", job.permit_number],
    job.inspection_on && ["Inspection", fmtDate(job.inspection_on)],
    job.town_fee_cents !== null && ["Town's own fee", money(job.town_fee_cents)],
  ].filter((x): x is string[] => !!x);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/jobs" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline hover:text-ink-2">All jobs</Link>
        <h1 className="display text-[36px] text-balance sm:text-[48px]">{job.address}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[15px] text-ink-2">{kindLabel(job.kind)}</span>
          <JobStatusMark status={job.status} />
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Notice className="text-[15px]">{info.says}</Notice>
          <Panel label="Messages">
            <PanelHeader title="Messages" />
            <div className="flex flex-col gap-6 px-5 pb-6">
              <Thread mine="contractor" them="PermitDo" messages={[{ id: 0, author: "contractor", body: job.description, created_at: job.created_at }, ...messages]} />
              {isClosed(job.status) ? null : <ReplyForm jobId={job.id} waiting={job.status === "needs_info"} />}
            </div>
          </Panel>
          {plan ? (
            <Panel label="Site plan">
              <PanelHeader title="Site plan" />
              <div className="px-5 pb-5"><SitePlan model={plan.model} className="h-auto max-h-[640px] w-full" /></div>
            </Panel>
          ) : null}
        </div>

        <aside className="flex flex-col gap-6">
          {isBillable(job.status) ? (
            <Panel label="Payment">
              <PanelHeader title="Payment" />
              <div className="flex flex-col gap-4 px-5 pb-5">
                {paid ? (
                  <>
                    <p className="text-[15px]">Paid. Thank you.</p>
                    {request?.status === "ready" ? <a href={`/jobs/${job.id}/package`} className={buttonVariants({ intent: "secondary" })}>Download the plans</a> : null}
                  </>
                ) : justPaid ? (
                  <p className="text-[15px]">Payment sent. This updates in a minute.</p>
                ) : (
                  <>
                    <p className="text-[15px] text-ink-2">${FILING_PRICE} for filing this permit</p>
                    <PayForm jobId={job.id} label={`Pay $${FILING_PRICE}`} />
                  </>
                )}
              </div>
            </Panel>
          ) : null}
          {facts.length ? (
            <Panel label="Permit">
              <PanelHeader title="Permit" />
              <dl className="flex flex-col gap-3 px-5 pb-5 text-[15px]">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4"><dt className="text-ink-2">{k}</dt><dd className="num text-right break-words">{v}</dd></div>
                ))}
              </dl>
            </Panel>
          ) : null}
          <Panel label="History">
            <PanelHeader title="History" />
            <ol className="flex flex-col gap-3 px-5 pb-5">
              {[...events].reverse().map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-4"><JobStatusMark status={e.status} /><span className="num text-sm text-ink-2">{fmtDay(e.created_at)}</span></li>
              ))}
            </ol>
          </Panel>
          {canCancel(job.status) ? <CancelJobForm jobId={job.id} /> : null}
        </aside>
      </div>
    </div>
  );
}
