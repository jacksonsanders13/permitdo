import Link from "next/link";
import { fmtDayTime } from "@/components/job-status";
import { Panel, PanelEmpty } from "@/components/ui/panel";
import { statusInfo } from "@/domain/service";
import { requireAdmin, type AdminLogRow } from "@/lib/admin";
import { AdminShell } from "../admin-shell";

export const metadata = { title: "Admin log" };
export const instant = false;

const WORDS: Record<string, string> = { opened_job: "Opened the job", opened_package: "Opened the package", updated_job: "Updated the job", messaged: "Messaged the contractor", noted: "Added a note" };
const FIELD: Record<string, string> = { jurisdiction: "permit office", permit_number: "permit number", town_fee_cents: "town's fee", inspection_on: "inspection" };

function what(r: AdminLogRow) {
  const { from, to } = r.detail;
  if (r.action !== "updated_job" || !from || !to) return WORDS[r.action] ?? r.action;
  if (from.status !== to.status) return `Moved from ${statusInfo(String(from.status)).admin} to ${statusInfo(String(to.status)).admin}`;
  const changed = Object.keys(FIELD).filter((k) => (from[k] || null) !== (to[k] || null)).map((k) => FIELD[k]);
  return changed.length ? `Changed the ${changed.join(", ")}` : WORDS.updated_job;
}

/** What admins opened and changed. The database only ever adds to this. */
export default async function LogPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_log", { p_limit: 200 });
  if (error) throw new Error(`Loading the log failed: ${error.message}`);
  const rows = (data ?? []) as AdminLogRow[];
  return (
    <AdminShell>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="display text-[48px]">Log</h1>
          <p className="mt-2 text-ink-2">Everything opened or changed from admin. Nobody can edit it. If something here wasn&apos;t you, change your password.</p>
        </div>
        <Panel label="Log">
          {rows.length ? (
            <ul>
              {rows.map((r) => (
                <li key={r.id} className="grid gap-x-6 gap-y-1 border-t border-line px-5 py-3 text-[15px] first:border-t-0 md:grid-cols-[150px_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                  <span className="num text-sm text-ink-2">{fmtDayTime(r.created_at)}</span>
                  <span>{what(r)}</span>
                  <span className="truncate">{r.address && r.job_id ? <Link href={`/admin/jobs/${r.job_id}`} className="underline hover:text-ink-2">{r.address}</Link> : "Deleted job"}</span>
                  <span className="truncate text-sm text-ink-2">{r.admin_email}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pt-6"><PanelEmpty>Nothing yet.</PanelEmpty></div>
          )}
        </Panel>
      </div>
    </AdminShell>
  );
}
