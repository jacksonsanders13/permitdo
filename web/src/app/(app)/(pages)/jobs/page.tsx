import Link from "next/link";
import { cookies } from "next/headers";
import { fmtDate, fmtDay, JobStatusMark } from "@/components/job-status";
import { SignPermission } from "@/components/permission";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import { detectType } from "@/domain/nc/conversation";
import { isBillable, isClosed, kindLabel } from "@/domain/service";
import { requireCompany } from "@/lib/company";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { parseAddress } from "@/lib/nc/gis";
import { liveAuthorization, loadJobs, paidJobs, type ServiceJob } from "@/lib/service";
import { NewJobForm } from "./job-forms";

export const metadata = { title: "Jobs" };
export const instant = false;

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** What they typed on the home page, spread into the form: the address and kind when they can be read. */
function fromPrompt(raw: string | undefined) {
  if (!raw) return undefined;
  try {
    const text = decodeURIComponent(raw).slice(0, 500);
    const a = parseAddress(text);
    return { description: text, address: a ? titleCase(`${a.number} ${a.street}`) : undefined, kind: detectType(text) ?? undefined };
  } catch {
    return undefined;
  }
}

function JobRow({ job, paid }: { job: ServiceJob; paid: boolean }) {
  const detail =
    job.status === "approved" && job.inspection_on ? `Inspection ${fmtDate(job.inspection_on)}`
    : isBillable(job.status) && !paid ? "Payment due"
    : job.permit_number ? `Permit ${job.permit_number}`
    : "";
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={`/jobs/${job.id}`} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 px-5 py-4 transition-colors hover:bg-ground sm:grid-cols-[minmax(0,1fr)_170px_150px_64px]">
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold">{job.address}</span>
          <span className="block truncate text-sm text-ink-2">{kindLabel(job.kind)}</span>
        </span>
        <JobStatusMark status={job.status} />
        <span className="text-sm text-ink-2 max-sm:col-span-2 empty:hidden sm:empty:block">{detail}</span>
        <span className="num hidden text-right text-sm text-ink-2 sm:block">{fmtDay(job.updated_at)}</span>
      </Link>
    </li>
  );
}

/** Every job the company has sent, the ones waiting on them first. */
export default async function JobsPage() {
  const { supabase, companyId, companyName, role } = await requireCompany();
  const [jobs, paid, auth, company, older, store] = await Promise.all([
    loadJobs(supabase, companyId),
    paidJobs(supabase, companyId),
    liveAuthorization(supabase, companyId),
    supabase.from("companies").select("qualifier_name").eq("id", companyId).maybeSingle<{ qualifier_name: string | null }>(),
    supabase.from("permit_requests").select("id", { count: "exact", head: true }).eq("company_id", companyId),
    cookies(),
  ]);
  const groups = [
    ["Needs you", jobs.filter((j) => j.status === "needs_info")],
    ["Going", jobs.filter((j) => j.status !== "needs_info" && !isClosed(j.status))],
    ["Finished", jobs.filter((j) => isClosed(j.status))],
  ] as const;
  const initial = fromPrompt(store.get(FIRST_PROMPT_COOKIE)?.value);
  const hasOlder = (older.count ?? 0) > jobs.filter((j) => j.request_id).length;

  return (
    <div className="flex max-w-[960px] flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="display text-[48px]">Jobs</h1>
        {jobs.length ? (
          <Sheet title="Send a job" trigger="Send a job" triggerProps={{ intent: "primary", size: "lg" }} defaultOpen={!!initial}>
            <NewJobForm initial={initial} />
          </Sheet>
        ) : null}
      </div>

      {!auth ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-sod-tint px-5 py-4">
          <p className="max-w-xl text-[15px]">
            <span className="font-semibold">We need your OK before we can file.</span>{" "}
            {role === "qualifier" ? "It's one signature, and it covers every permit you send us." : "The license holder has to sign in and give it."}
          </p>
          {role === "qualifier" ? <SignPermission company={companyName} name={company.data?.qualifier_name ?? undefined} intent={jobs.length ? "secondary" : "primary"} /> : null}
        </div>
      ) : null}

      {jobs.length ? (
        groups.map(([title, list]) =>
          list.length ? (
            <Panel key={title} label={title}>
              <PanelHeader title={title} action={<span className="num text-sm text-ink-2">{list.length}</span>} />
              <ul>{list.map((j) => <JobRow key={j.id} job={j} paid={paid.has(j.id)} />)}</ul>
            </Panel>
          ) : null,
        )
      ) : (
        <Panel label="Send your first job" className="max-w-[620px]">
          <PanelHeader title="Send your first job" />
          <div className="px-5 pb-6"><NewJobForm initial={initial} /></div>
        </Panel>
      )}

      {hasOlder ? <p className="text-sm text-ink-2"><Link href="/plans" className="font-semibold text-ink underline hover:text-ink-2">Permits you made yourself</Link> before we started filing them</p> : null}
    </div>
  );
}
