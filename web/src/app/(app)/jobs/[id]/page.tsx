import Link from "next/link";
import { notFound } from "next/navigation";
import { Elevation } from "@/components/elevation";
import { StatusBadge, VerdictBadge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import type { Outcome } from "@/domain/rules/types";
import { requireCompany } from "@/lib/company";
import { todayInFlorida } from "@/lib/dates";
import { approvalKey, loadJob } from "@/lib/job";
import { describeFinding } from "@/lib/messages";
import { AddApprovalForm, AddConfigForm, AddOpeningForm, AssignConfig, ContractToggle, DeleteButton, RunChecksButton } from "./job-forms";

const severity: Record<Outcome, number> = { pass: 0, warn: 1, engineer: 2, fail: 3 };
const worst = (os: Outcome[]) => os.reduce<Outcome>((w, o) => (severity[o] > severity[w] ? o : w), "pass");
const fmtDate = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "No date");
const n = (v: number) => Number(v).toString();

// Per-user page: it must check the session before showing anything, so it can't be an instant
// (prerendered) navigation. Documented opt-out; loading.tsx shows a skeleton meanwhile.
export const instant = false;

export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const { supabase } = await requireCompany();
  const data = await loadJob(supabase, id);
  if (!data) notFound();
  const { job, approvals, configs, openings, latestRun, findings } = data;

  const locked = ["approved", "filed", "issued", "closed", "cancelled"].includes(job.status);
  const today = todayInFlorida();
  const current = !!latestRun && latestRun.job_version === job.version;
  const approvalById = new Map(approvals.map((a) => [a.id, a]));
  const approvalName = (a: (typeof approvals)[number]) => `${a.source === "fl_pa" ? "FL" : "NOA"} ${a.number}${a.revision ? `-${a.revision}` : ""}`;
  const configOptions = configs.map((c) => {
    const a = approvalById.get(c.product_approval_id);
    return { id: c.id, label: `${a ? approvalName(a) : "?"}: ${c.label}` };
  });

  const subjectOf = (p: Record<string, unknown>) => p.subject as { kind?: string; approvalKey?: string } | undefined;
  const rows = openings.map((o) => {
    const c = configs.find((x) => x.id === o.approval_config_id);
    const a = c ? approvalById.get(c.product_approval_id) : undefined;
    const fs = current
      ? [...findings.filter((f) => f.opening_id === o.id), ...(a ? findings.filter((f) => subjectOf(f.params)?.approvalKey === approvalKey(a)) : [])]
      : [];
    return { o, outcome: fs.length ? worst(fs.map((f) => f.outcome)) : null, problems: fs.filter((f) => f.outcome !== "pass") };
  });
  const packageFindings = current ? findings.filter((f) => subjectOf(f.params)?.kind === "package") : [];
  const count = (o: Outcome) => rows.filter((r) => r.outcome === o).length;
  const passing = count("pass") + count("warn");

  const verdict = !latestRun
    ? "Not checked yet. Add the openings and their product approvals, then run checks."
    : !current
      ? "Something changed since the last check. Run checks again before you rely on these results."
      : openings.length === 0
        ? "No openings yet."
        : count("fail") + count("engineer") === 0 && packageFindings.every((f) => f.outcome !== "fail")
          ? `All ${openings.length} openings pass. This job is ready for its permit package.`
          : `${passing} of ${openings.length} openings pass.${count("fail") ? ` ${count("fail")} ${count("fail") === 1 ? "fails" : "fail"}.` : ""}${count("engineer") ? ` ${count("engineer")} ${count("engineer") === 1 ? "needs" : "need"} an engineer.` : ""}`;

  return (
    <div className="flex flex-col gap-6">
      {/* header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link href="/" className="text-sm text-ink-2 hover:text-ink">Jobs</Link>
          <h1 className="display mt-1 text-[34px] text-ink sm:text-[42px]">{job.address_line}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2">
            <StatusBadge value={job.status} />
            <span>{job.city} {job.zip}</span>
            <span className="text-line-strong">/</span>
            <span>{job.jurisdictions?.name}</span>
          </div>
        </div>
        <RunChecksButton jobId={job.id} disabled={locked} />
      </div>

      {/* elevation + verdict */}
      <section className="rounded-2xl border border-line bg-surface px-4 pt-6 pb-5 sm:px-8">
        <Elevation openings={rows.map((r) => ({ mark: r.o.mark, type: r.o.opening_type, widthIn: Number(r.o.width_in), heightIn: Number(r.o.height_in), units: r.o.unit_count, outcome: r.outcome }))} />
        <p className="display mt-5 border-t border-line pt-4 text-[20px] text-ink sm:text-[22px]">{verdict}</p>
        {latestRun ? (
          <p className="mt-1 text-xs text-ink-3">
            Last checked {new Date(latestRun.ran_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
          </p>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* openings */}
        <section className="min-w-0 rounded-2xl border border-line bg-surface">
          <header className="flex items-center justify-between gap-4 px-5 py-4">
            <h2 className="display text-[22px]">Openings</h2>
            <Sheet title="Add an opening" description="Use the mark from the plans and the required pressures from the wind calc." trigger="Add opening" triggerProps={{ disabled: locked }}>
              <AddOpeningForm jobId={job.id} configs={configOptions} />
            </Sheet>
          </header>
          {openings.length === 0 ? (
            <p className="border-t border-line px-5 py-10 text-center text-ink-2">No openings yet. Add each window and door you&apos;re replacing.</p>
          ) : (
            <div className="relative overflow-x-auto border-t border-line">
              {/* relative (above) contains the absolutely-positioned sr-only header so it can't widen the page */}
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink-3">
                    <th className="w-[22%] px-5 py-2.5 font-medium">Opening</th>
                    <th className="px-3 py-2.5 font-medium">Size</th>
                    <th className="px-3 py-2.5 font-medium">Required</th>
                    <th className="w-[38%] px-3 py-2.5 font-medium">Product approval row</th>
                    <th className="px-3 py-2.5 font-medium">Result</th>
                    <th className="px-4 py-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                {/* One tbody per opening so its reasons can span the full width beneath it. */}
                {rows.map(({ o, outcome, problems }) => (
                  <tbody key={o.id} className="border-t border-line">
                    <tr>
                      <td className="px-5 pt-3.5 pb-3 align-middle">
                        <div className="font-semibold text-ink">{o.mark}</div>
                        <div className="text-xs text-ink-2">{o.opening_type}{o.unit_count > 1 ? `, ${o.unit_count} units mulled` : ""}</div>
                      </td>
                      <td className="num px-3 align-middle whitespace-nowrap">{n(o.width_in)} × {n(o.height_in)} in</td>
                      <td className="num px-3 align-middle whitespace-nowrap">+{n(o.required_pos_psf)} / −{n(o.required_neg_psf)}</td>
                      <td className="px-3 align-middle">
                        <AssignConfig jobId={job.id} openingId={o.id} mark={o.mark} current={o.approval_config_id} configs={configOptions} disabled={locked} />
                      </td>
                      <td className="px-3 align-middle">
                        {outcome ? <VerdictBadge outcome={outcome} /> : <span className="text-xs whitespace-nowrap text-ink-3">{current || !latestRun ? "Not checked" : "Out of date"}</span>}
                      </td>
                      <td className="px-4 text-right align-middle"><DeleteButton jobId={job.id} table="openings" rowId={o.id} label={o.mark} disabled={locked} /></td>
                    </tr>
                    {problems.length ? (
                      <tr>
                        <td colSpan={6} className="px-5 pb-3.5">
                          <ul className="flex flex-col gap-1 rounded-lg bg-ground px-3 py-2">
                            {problems.map((p, i) => (
                              <li key={i} className={`text-[13px] leading-snug ${p.outcome === "fail" ? "text-fail" : "text-eng"}`}>{describeFinding(p.message_code, p.params)}</li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          {/* package checks */}
          <section className="rounded-2xl border border-line bg-surface">
            <h2 className="display px-5 pt-4 pb-3 text-[22px]">Package</h2>
            <ul className="divide-y divide-line border-t border-line">
              <li className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium">Signed contract</div>
                  <div className="text-xs text-ink-2">{job.contract_signed_confirmed ? "Confirmed" : "Not confirmed yet"}</div>
                </div>
                <ContractToggle jobId={job.id} signed={job.contract_signed_confirmed} disabled={locked} />
              </li>
              {packageFindings.filter((f) => f.rule_id !== "CONTRACT_SIGNED").map((f, i) => (
                <li key={i} className="flex items-start justify-between gap-3 px-5 py-3">
                  <span className="text-sm text-ink">{describeFinding(f.message_code, f.params)}</span>
                  <VerdictBadge outcome={f.outcome} />
                </li>
              ))}
              {!current ? <li className="px-5 py-3 text-xs text-ink-3">License and insurance results appear after you run checks.</li> : null}
            </ul>
          </section>

          {/* product approvals */}
          <section className="rounded-2xl border border-line bg-surface">
            <header className="flex items-center justify-between gap-3 px-5 py-4">
              <h2 className="display text-[22px]">Product approvals</h2>
              <Sheet title="Add a product approval" description="A Miami-Dade NOA or a Florida Product Approval, as printed on its first page." trigger="Add" triggerProps={{ disabled: locked }}>
                <AddApprovalForm jobId={job.id} />
              </Sheet>
            </header>
            {approvals.length === 0 ? (
              <p className="border-t border-line px-5 py-8 text-center text-sm text-ink-2">Add the NOA for each product you&apos;re installing.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {approvals.map((a) => {
                  const rowsFor = configs.filter((c) => c.product_approval_id === a.id);
                  return (
                    <li key={a.id} className="px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold">{approvalName(a)}</div>
                          <div className="text-xs text-ink-2">{[a.manufacturer, a.product_name].filter(Boolean).join(", ") || "Manufacturer not entered"}</div>
                          <div className="num mt-1 text-xs text-ink-2">
                            {a.expires_on && a.expires_on < today
                              ? <span className="font-semibold text-fail">Expired {fmtDate(a.expires_on)}.</span>
                              : <>Expires {fmtDate(a.expires_on)}.</>}{" "}
                            {a.hvhz_approved ? "HVHZ approved." : <span className="font-semibold text-fail">Not HVHZ approved.</span>} {a.code_edition_year ? `FBC ${a.code_edition_year}.` : ""}
                          </div>
                        </div>
                        <DeleteButton jobId={job.id} table="product_approvals" rowId={a.id} label={approvalName(a)} disabled={locked} />
                      </div>
                      {rowsFor.length ? (
                        <ul className="mt-3 flex flex-col gap-1.5">
                          {rowsFor.map((c) => (
                            <li key={c.id} className="rounded-lg bg-ground px-3 py-2 text-xs">
                              <div className="font-medium text-ink">{c.label}</div>
                              <div className="num text-ink-2">Up to {n(c.max_width_in)} × {n(c.max_height_in)} in, rated +{n(c.rated_pos_psf)} / −{n(c.rated_neg_psf)} psf{c.mullion_covered ? ", mullions covered" : ""}</div>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="mt-2 text-xs text-eng">No rating rows yet. Add the row this job uses.</p>}
                    </li>
                  );
                })}
              </ul>
            )}
            {approvals.length ? (
              <div className="border-t border-line px-5 py-3">
                <Sheet title="Add a rating row" description="One row from the approval's design pressure table." trigger="Add rating row" triggerProps={{ intent: "quiet", disabled: locked }}>
                  <AddConfigForm jobId={job.id} approvals={approvals.map((a) => ({ id: a.id, label: approvalName(a) }))} />
                </Sheet>
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
