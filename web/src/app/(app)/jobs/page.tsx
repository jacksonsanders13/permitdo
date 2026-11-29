import Link from "next/link";
import { cookies } from "next/headers";
import { FIRST_ADDRESS_COOKIE, splitAddress } from "@/lib/first-address";
import { StatusBadge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { requireCompany } from "@/lib/company";
import { NewJobForm } from "./new-job-form";

export const metadata = { title: "Jobs" };
// Per-user page (session required), so not an instant navigation. See jobs/[id]/page.tsx.
export const instant = false;

const updated = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });

export default async function JobsPage() {
  const { supabase } = await requireCompany();
  const [jobs, jurisdictions] = await Promise.all([
    supabase
      .from("jobs")
      .select("id, address_line, city, zip, status, updated_at, jurisdictions(name)")
      .order("updated_at", { ascending: false })
      .returns<{ id: string; address_line: string; city: string; zip: string; status: string; updated_at: string; jurisdictions: { name: string } | null }[]>(),
    supabase.from("jurisdictions").select("id, name").eq("active", true).order("name"),
  ]);
  if (jobs.error) throw new Error(jobs.error.message);
  if (jurisdictions.error) throw new Error(jurisdictions.error.message);
  // Address typed on the landing page: open New job with it filled in.
  const firstAddress = (await cookies()).get(FIRST_ADDRESS_COOKIE)?.value;
  const prefill = firstAddress ? splitAddress(firstAddress) : undefined;

  const newJob = (
    <Sheet title="New job" description="One permit for one address" trigger="New job" triggerProps={{ intent: "primary", size: "md" }} defaultOpen={!!prefill}>
      <NewJobForm jurisdictions={jurisdictions.data} prefill={prefill} />
    </Sheet>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="display text-[40px] tracking-[-0.02em] text-ink">Jobs</h1>
        {/* one primary per screen: the empty state carries it when there are no jobs */}
        {jobs.data.length ? newJob : null}
      </div>

      {jobs.data.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-16 text-center">
          <h2 className="display text-[22px]">Start your first permit</h2>
          <p className="mx-auto mt-2 max-w-md text-ink-2">
            Add the job address, then its product approvals and openings. PermitDo checks every opening against its NOA before you file
          </p>
          <div className="mt-6 flex justify-center">{newJob}</div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <ul className="divide-y divide-line">
            {jobs.data.map((j) => (
              <li key={j.id}>
                <Link href={`/jobs/${j.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 px-5 py-4 transition-colors duration-100 hover:bg-ground sm:grid-cols-[minmax(0,1fr)_14rem_8rem_4rem]">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{j.address_line}</span>
                    <span className="block text-sm text-ink-2">{j.city} {j.zip}</span>
                  </span>
                  <span className="hidden truncate text-sm text-ink-2 sm:block">{j.jurisdictions?.name}</span>
                  <span className="justify-self-end sm:justify-self-start"><StatusBadge value={j.status} /></span>
                  <span className="num hidden text-right text-sm text-ink-3 sm:block">{updated.format(new Date(j.updated_at))}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
