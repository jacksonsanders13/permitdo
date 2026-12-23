import Link from "next/link";
import { fmtDate, fmtDay, JobStatusMark } from "@/components/job-status";
import { Notice, Panel, PanelEmpty } from "@/components/ui/panel";
import { FILING_PRICE, isBillable, kindLabel, QUEUES } from "@/domain/service";
import { requireAdmin, type AdminJobRow } from "@/lib/admin";
import { cn } from "@/lib/cn";
import { AdminShell } from "./admin-shell";

export const metadata = { title: "Admin" };
export const instant = false;

/** What stands in the way of this job, or what's next, in a few words. */
function flagsFor(j: AdminJobRow): string[] {
  return [
    !j.authorized && !isBillable(j.status) && j.status !== "cancelled" ? "No permission to file" : "",
    j.last_author === "contractor" && j.status !== "done" && j.status !== "cancelled" ? "They wrote last" : "",
    isBillable(j.status) && !j.paid ? "Not paid" : "",
    j.inspection_on && j.status !== "done" ? `Inspection ${fmtDate(j.inspection_on)}` : "",
  ].filter(Boolean);
}

export default async function AdminQueue({ searchParams }: PageProps<"/admin">) {
  const [{ supabase }, { q }] = await Promise.all([requireAdmin(), searchParams]);
  const { data, error } = await supabase.rpc("admin_jobs");
  if (error) throw new Error(`Loading the queue failed: ${error.message}`);
  const jobs = (data ?? []) as AdminJobRow[];
  const current = QUEUES.find(([id]) => id === q) ?? QUEUES[0];
  const inQueue = (statuses: readonly string[]) => jobs.filter((j) => statuses.includes(j.status));
  // Oldest first where there's work to do, so nobody waits at the bottom; newest first in the archive.
  const list = inQueue(current[2]);
  if (current[0] !== "closed") list.sort((a, b) => a.updated_at.localeCompare(b.updated_at));
  const unpaid = jobs.filter((j) => isBillable(j.status) && !j.paid).length;

  return (
    <AdminShell>
      <div className="flex flex-col gap-6">
        <h1 className="display text-[48px]">Queue</h1>
        {unpaid ? <Notice>{unpaid} filed {unpaid === 1 ? "permit isn't" : "permits aren't"} paid yet, ${unpaid * FILING_PRICE} in all</Notice> : null}
        <nav aria-label="Queues" className="flex gap-2 overflow-x-auto">
          {QUEUES.map(([id, label, statuses]) => (
            <Link key={id} href={id === "todo" ? "/admin" : `/admin?q=${id}`} aria-current={id === current[0] ? "page" : undefined} className={cn("flex h-11 items-center gap-2 rounded-lg px-4 text-[15px] whitespace-nowrap", id === current[0] ? "bg-ink font-semibold text-white" : "text-ink-2 hover:bg-surface hover:text-ink")}>
              {label}
              <span className="num">{inQueue(statuses).length}</span>
            </Link>
          ))}
        </nav>
        <Panel label={current[1]}>
          {list.length ? (
            <ul>
              {list.map((j) => (
                <li key={j.id} className="border-t border-line first:border-t-0">
                  <Link href={`/admin/jobs/${j.id}`} className="grid min-h-16 items-center gap-x-6 gap-y-1 px-5 py-4 transition-colors hover:bg-ground md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_170px_minmax(0,1fr)_60px]">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{j.address}</span>
                      <span className="block text-sm text-ink-2">{kindLabel(j.kind)}{j.jurisdiction ? `, ${j.jurisdiction}` : ""}</span>
                    </span>
                    <span className="truncate text-[15px]">{j.company_name}</span>
                    <JobStatusMark status={j.status} admin />
                    <span className="text-sm text-eng-ink empty:hidden md:empty:block">{flagsFor(j).join(". ")}</span>
                    <span className="num text-sm text-ink-2 md:text-right">{fmtDay(j.updated_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pt-6"><PanelEmpty>{current[0] === "todo" ? "Nothing to do right now. New jobs land here." : "Nothing here."}</PanelEmpty></div>
          )}
        </Panel>
      </div>
    </AdminShell>
  );
}
