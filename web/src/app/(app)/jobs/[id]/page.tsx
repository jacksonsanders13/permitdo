import Link from "next/link";
import { notFound } from "next/navigation";
import { Elevation } from "@/components/elevation";
import { MarkTag } from "@/components/mark-tag";
import { PendingBadge, StatusBadge, VerdictBadge } from "@/components/ui/badge";
import { Panel, PanelEmpty, PanelHeader } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import type { Outcome } from "@/domain/rules/types";
import { cn } from "@/lib/cn";
import { requireCompany } from "@/lib/company";
import { todayInFlorida } from "@/lib/dates";
import { approvalKey, loadJob, type FindingRow } from "@/lib/job";
import { describeFinding, describeFix } from "@/lib/messages";
import { jobVerdict, PENDING_CODES } from "@/lib/verdict";
import { ApprovalForm, AssignConfig, ConfigForm, ConfirmDelete, ContractToggle, OpeningForm, RunChecksButton } from "./job-forms";

const severity: Record<Outcome, number> = { pass: 0, warn: 1, engineer: 2, fail: 3 };
const worst = (os: Outcome[]) => os.reduce<Outcome>((w, o) => (severity[o] > severity[w] ? o : w), "pass");
const fmtDate = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "no date");
const n = (v: number) => Number(v).toString();
const plural = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

// Per-user page: it must check the session before showing anything, so it can't be an instant
// (prerendered) navigation. Documented opt-out; loading.tsx shows a skeleton meanwhile.
export const instant = false;

/** A finding and what to do about it. Stale ones keep full contrast and get a grey rule instead of fading. */
function Problem({ f }: { f: FindingRow }) {
  const fix = describeFix(f.message_code, f.params);
  return (
    <li className="text-sm leading-snug">
      <span className={f.outcome === "fail" ? "text-fail-ink" : "text-eng-ink"}>{describeFinding(f.message_code, f.params)}</span>
      {fix ? <span className="block text-ink-2">{fix}</span> : null}
    </li>
  );
}

function ProblemList({ stale, children }: { stale: boolean; children: React.ReactNode }) {
  return (
    <ul className={cn("flex flex-col gap-2 rounded-lg bg-ground px-3 py-2", stale && "border-l-2 border-line-strong")}>
      {stale ? <li className="text-xs text-ink-2">From the last check</li> : null}
      {children}
    </ul>
  );
}

export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const { supabase } = await requireCompany();
  const data = await loadJob(supabase, id);
  if (!data) notFound();
  const { job, approvals, configs, openings, latestRun, findings } = data;

  const locked = ["approved", "filed", "issued", "closed", "cancelled"].includes(job.status);
  const today = todayInFlorida();
  const current = !!latestRun && latestRun.job_version === job.version;
  const stale = !!latestRun && !current;
  const approvalById = new Map(approvals.map((a) => [a.id, a]));
  const approvalName = (a: (typeof approvals)[number]) => `${a.source === "fl_pa" ? "FL" : "NOA"} ${a.number}${a.revision ? `-${a.revision}` : ""}`;
  const configOptions = configs.map((c) => {
    const a = approvalById.get(c.product_approval_id);
    return { id: c.id, label: `${a ? approvalName(a) : "?"}: ${c.label}` };
  });
  const approvalOptions = approvals.map((a) => ({ id: a.id, label: approvalName(a) }));

  // ---------------------------------------------------------------- results
  const subjectOf = (p: Record<string, unknown>) => p.subject as { kind?: string; approvalKey?: string } | undefined;
  const findingsForApproval = (key: string) => findings.filter((f) => subjectOf(f.params)?.approvalKey === key);
  const rows = openings.map((o) => {
    const c = configs.find((x) => x.id === o.approval_config_id);
    const a = c ? approvalById.get(c.product_approval_id) : undefined;
    const own = findings.filter((f) => f.opening_id === o.id);
    const viaApproval = a ? findingsForApproval(approvalKey(a)) : [];
    const all = [...own, ...viaApproval];
    return {
      o,
      approval: a,
      outcome: current && all.length ? worst(all.map((f) => f.outcome)) : null,
      problems: own.filter((f) => f.outcome !== "pass"),
      approvalProblem: viaApproval.some((f) => f.outcome !== "pass"),
    };
  });
  const packageFindings = findings.filter((f) => subjectOf(f.params)?.kind === "package");
  const contractFinding = packageFindings.find((f) => f.rule_id === "CONTRACT_SIGNED");
  const count = (o: Outcome) => rows.filter((r) => r.outcome === o).length;

  // ---------------------------------------------------------------- setup: the real order of work
  const steps = [
    { done: approvals.length > 0, label: "Add the product approval (NOA)" },
    { done: configs.length > 0, label: "Add the rating row this job uses" },
    { done: openings.length > 0, label: "Add each window and door" },
    { done: job.contract_signed_confirmed, label: "Confirm the signed contract" },
  ];
  const setupStep = steps.findIndex((s) => !s.done); // -1 = all done
  const canCheck = steps[0].done && steps[1].done && steps[2].done;
  // The strip stays until the first check, so adding the 2nd, 3rd… opening is still prompted.
  const showSetup = !locked && (setupStep !== -1 || !latestRun);

  // ---------------------------------------------------------------- verdict (shared with the Run checks toast)
  let headline: string;
  let detail: string | null = null;
  let ready = false;
  if (!canCheck) headline = "Set up the job, then run checks";
  else if (!latestRun) headline = "Ready to check";
  else if (stale) {
    headline = "Something changed since the last check";
    detail = "Run checks again before you rely on these results";
  } else {
    const v = jobVerdict({
      openings: openings.length,
      failing: count("fail"),
      engineer: count("engineer"),
      packageFailCodes: packageFindings.filter((f) => f.outcome === "fail").map((f) => f.message_code),
      reviewApprovals: approvals.filter((a) => findingsForApproval(approvalKey(a)).some((f) => f.outcome === "warn")).length,
    });
    ({ headline, detail, ready } = v);
  }

  // One primary per screen: the setup strip owns the primary while it shows; panel headers stay secondary.
  const openingSheet = (primary: boolean, label = "Add opening") => (
    <Sheet title="Add an opening" description="Use the mark from the plans and the required pressures from the wind calc." trigger={label} triggerProps={{ intent: primary ? "primary" : "secondary", disabled: locked }}>
      <OpeningForm jobId={job.id} configs={configOptions} />
    </Sheet>
  );
  const approvalSheet = (primary: boolean) => (
    <Sheet title="Add a product approval" description="A Miami-Dade NOA or a Florida Product Approval, as printed on its first page." trigger="Add approval" triggerProps={{ intent: primary ? "primary" : "secondary", disabled: locked }}>
      <ApprovalForm jobId={job.id} />
    </Sheet>
  );
  const configSheet = (approvalId: string | undefined, primary = false) => (
    <Sheet title="Add a rating row" description="One row from the approval's design pressure table." trigger="Add rating row" triggerProps={{ intent: primary ? "primary" : "secondary", disabled: locked || approvals.length === 0 }}>
      <ConfigForm jobId={job.id} approvals={approvalOptions} approvalId={approvalId} />
    </Sheet>
  );

  return (
    <div className="flex flex-col gap-6">
      {/* header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link href="/jobs" className="text-sm text-ink-2 hover:text-ink">Jobs</Link>
          <h1 className="display mt-1 text-[32px] tracking-[-0.01em] sm:text-[40px] sm:tracking-[-0.02em]">{job.address_line}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2">
            <StatusBadge value={job.status} />
            <span>{job.city} {job.zip}</span>
            <span>{job.jurisdictions?.name}</span>
          </div>
        </div>
        <RunChecksButton jobId={job.id} disabled={locked || !canCheck} reason={canCheck ? undefined : "Finish the first three setup steps"} />
      </div>

      {/* guided setup */}
      {showSetup ? (
        <Panel label="Set up this job" className="self-stretch px-5 py-5">
          <h2 className="display text-[22px]">Set up this job</h2>
          <p className="mt-1 text-sm text-ink-2">Each window and door is checked against one row of its NOA, so work in this order</p>
          <ol className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {steps.map((s, i) => (
              <li key={i} className={cn("flex flex-col items-start gap-3 rounded-xl border p-4", i === setupStep ? "border-brand bg-brand-tint/40" : "border-line")}>
                <div className="flex items-start gap-3">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold", s.done ? "bg-ink-2 text-white" : i === setupStep ? "bg-brand text-white" : "bg-ground text-ink-2")} aria-hidden="true">
                    {s.done ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                    ) : i + 1}
                  </span>
                  <span className={cn("text-sm font-medium", s.done && "text-ink-2")}>{s.label}</span>
                </div>
                {i === setupStep
                  ? i === 0 ? approvalSheet(true)
                    : i === 1 ? configSheet(approvals[0]?.id, true)
                    : i === 2 ? openingSheet(true)
                    : <ContractToggle jobId={job.id} signed={false} disabled={locked} primary />
                  : null}
                {i === 2 && s.done && !latestRun ? openingSheet(false, "Add another") : null}
              </li>
            ))}
          </ol>
          {setupStep === -1 ? <p className="mt-4 text-sm text-ink-2">All set. Add any remaining windows and doors, then run checks</p> : null}
        </Panel>
      ) : null}

      {/* elevation + verdict: the one bright moment */}
      <Panel className="self-stretch px-5 py-6">
        <Elevation openings={rows.map((r) => ({ mark: r.o.mark, type: r.o.opening_type, widthIn: Number(r.o.width_in), heightIn: Number(r.o.height_in), units: r.o.unit_count, outcome: r.outcome }))} />
        <div className="mt-5 border-t border-line pt-4">
          <p className={cn("text-lg leading-snug font-semibold", ready ? "text-pass-ink" : "text-ink")}>{headline}</p>
          {detail ? <p className="mt-1 text-sm text-ink-2">{detail}</p> : null}
          {latestRun ? (
            <p className="mt-1 text-xs text-ink-3">
              Last checked {new Date(latestRun.ran_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
            </p>
          ) : null}
        </div>
      </Panel>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* openings */}
        <Panel>
          <PanelHeader title="Openings" action={openingSheet(false)} />
          {openings.length === 0 ? (
            <PanelEmpty>No openings yet. Add each window and door you&apos;re replacing</PanelEmpty>
          ) : (
            <>
              {/* phone: one card per opening */}
              <ul className="divide-y divide-line border-t border-line md:hidden">
                {rows.map(({ o, approval, outcome, problems, approvalProblem }) => (
                  <li key={o.id} className="flex flex-col gap-3 px-5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <MarkTag mark={o.mark} type={o.opening_type} />
                        <div>
                          <div className="text-sm">{o.opening_type}{o.unit_count > 1 ? `, ${o.unit_count} units mulled` : ""}</div>
                          <div className="num text-xs text-ink-2">{n(o.width_in)} × {n(o.height_in)} in, required +{n(o.required_pos_psf)} / −{n(o.required_neg_psf)} psf</div>
                        </div>
                      </div>
                      {outcome ? <VerdictBadge outcome={outcome} /> : null}
                    </div>
                    <AssignConfig jobId={job.id} openingId={o.id} mark={o.mark} current={o.approval_config_id} configs={configOptions} disabled={locked} />
                    {problems.length || approvalProblem ? (
                      <ProblemList stale={stale}>
                        {problems.map((p, i) => <Problem key={i} f={p} />)}
                        {approvalProblem && approval ? <li className="text-sm text-ink-2">Its NOA has a problem. <a href={`#approval-${approval.id}`} className="text-brand-deep underline underline-offset-2">See {approvalName(approval)}</a></li> : null}
                      </ProblemList>
                    ) : null}
                    <div className="flex justify-end gap-1">
                      <Sheet title={`Edit ${o.mark}`} trigger="Edit" triggerProps={{ intent: "quiet", disabled: locked }}>
                        <OpeningForm jobId={job.id} configs={configOptions} initial={o} />
                      </Sheet>
                      <ConfirmDelete jobId={job.id} table="openings" rowId={o.id} label={o.mark} disabled={locked} />
                    </div>
                  </li>
                ))}
              </ul>

              {/* tablet and desktop: table */}
              <div className="relative hidden overflow-x-auto border-t border-line md:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-ink-2">
                      <th className="px-5 py-3 font-medium">Opening</th>
                      <th className="px-3 py-3 font-medium">Size and required psf</th>
                      <th className="w-[34%] px-3 py-3 font-medium">Rating row</th>
                      <th className="px-3 py-3 font-medium">Result</th>
                      <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  {rows.map(({ o, approval, outcome, problems, approvalProblem }) => (
                    <tbody key={o.id} className="border-t border-line">
                      <tr>
                        <td className="px-5 py-4 align-middle">
                          <div className="flex items-center gap-3">
                            <MarkTag mark={o.mark} type={o.opening_type} />
                            <span className="text-ink-2">{o.opening_type}{o.unit_count > 1 ? `, ${o.unit_count} mulled` : ""}</span>
                          </div>
                        </td>
                        <td className="num px-3 py-4 align-middle whitespace-nowrap">
                          <div>{n(o.width_in)} × {n(o.height_in)} in</div>
                          <div className="text-xs text-ink-2">+{n(o.required_pos_psf)} / −{n(o.required_neg_psf)} psf</div>
                        </td>
                        <td className="px-3 py-4 align-middle">
                          <AssignConfig jobId={job.id} openingId={o.id} mark={o.mark} current={o.approval_config_id} configs={configOptions} disabled={locked} />
                        </td>
                        <td className="px-3 py-4 align-middle">
                          {outcome ? <VerdictBadge outcome={outcome} /> : <span className="text-xs whitespace-nowrap text-ink-2">{latestRun ? "Out of date" : "Not checked"}</span>}
                        </td>
                        <td className="px-5 py-4 text-right align-middle whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <Sheet title={`Edit ${o.mark}`} trigger="Edit" triggerProps={{ intent: "quiet", disabled: locked }}>
                              <OpeningForm jobId={job.id} configs={configOptions} initial={o} />
                            </Sheet>
                            <ConfirmDelete jobId={job.id} table="openings" rowId={o.id} label={o.mark} disabled={locked} />
                          </div>
                        </td>
                      </tr>
                      {problems.length || approvalProblem ? (
                        <tr>
                          <td colSpan={5} className="px-5 pb-4">
                            <ProblemList stale={stale}>
                              {problems.map((p, i) => <Problem key={i} f={p} />)}
                              {approvalProblem && approval ? <li className="text-sm text-ink-2">Its NOA has a problem. <a href={`#approval-${approval.id}`} className="text-brand-deep underline underline-offset-2">See {approvalName(approval)}</a></li> : null}
                            </ProblemList>
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  ))}
                </table>
              </div>
            </>
          )}
        </Panel>

        <div className="flex min-w-0 flex-col gap-6">
          {/* product approvals */}
          <Panel>
            <PanelHeader title="Product approvals" action={approvalSheet(false)} />
            {approvals.length === 0 ? (
              <PanelEmpty>Add the NOA for each product you&apos;re installing</PanelEmpty>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {approvals.map((a) => {
                  const rowsFor = configs.filter((c) => c.product_approval_id === a.id);
                  const issues = findingsForApproval(approvalKey(a)).filter((f) => f.outcome !== "pass");
                  const users = rows.filter((r) => r.approval?.id === a.id).map((r) => r.o);
                  const unassignsOnDelete = openings.filter((o) => rowsFor.some((c) => c.id === o.approval_config_id)).map((o) => o.mark);
                  const expired = !!a.expires_on && a.expires_on < today;
                  return (
                    <li key={a.id} id={`approval-${a.id}`} className="flex scroll-mt-6 flex-col gap-3 px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold">{approvalName(a)}</div>
                          <div className="text-sm text-ink-2">{[a.manufacturer, a.product_name].filter(Boolean).join(", ") || "Manufacturer not entered"}</div>
                          <div className="num mt-1 text-xs text-ink-2">
                            {expired ? <span className="font-semibold text-fail-ink">Expired {fmtDate(a.expires_on)}</span> : <>Expires {fmtDate(a.expires_on)}</>}
                            {", "}
                            {a.hvhz_approved ? "HVHZ approved" : <span className="font-semibold text-fail-ink">not marked HVHZ approved</span>}
                            {a.code_edition_year ? `, ${a.code_edition_year} code` : ""}
                          </div>
                          {users.length ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1">
                              <span className="mr-1 text-xs text-ink-2">Used by</span>
                              {users.map((o) => <MarkTag key={o.id} mark={o.mark} type={o.opening_type} />)}
                            </div>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-start gap-1">
                          <Sheet title={`Edit ${approvalName(a)}`} trigger="Edit" triggerProps={{ intent: "quiet", disabled: locked }}>
                            <ApprovalForm jobId={job.id} initial={a} />
                          </Sheet>
                          <ConfirmDelete
                            jobId={job.id}
                            table="product_approvals"
                            rowId={a.id}
                            label={approvalName(a)}
                            disabled={locked}
                            consequence={[
                              rowsFor.length ? `Also deletes ${plural(rowsFor.length, "rating row", "rating rows")}` : "",
                              unassignsOnDelete.length ? `unassigns ${unassignsOnDelete.join(", ")}` : "",
                            ].filter(Boolean).join(" and ") || undefined}
                          />
                        </div>
                      </div>
                      {issues.length ? <ProblemList stale={stale}>{issues.map((f, i) => <Problem key={i} f={f} />)}</ProblemList> : null}
                      {rowsFor.length ? (
                        <ul className="flex flex-col gap-2">
                          {rowsFor.map((c) => {
                            const usedBy = openings.filter((o) => o.approval_config_id === c.id).map((o) => o.mark);
                            return (
                              <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg bg-ground px-3 py-2">
                                <div className="min-w-0 text-xs">
                                  <div className="font-medium text-ink">{c.label}</div>
                                  <div className="num text-ink-2">Up to {n(c.max_width_in)} × {n(c.max_height_in)} in, rated +{n(c.rated_pos_psf)} / −{n(c.rated_neg_psf)} psf{c.mullion_covered ? ", mullions covered" : ""}</div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <Sheet title="Edit rating row" trigger="Edit" triggerProps={{ intent: "quiet", disabled: locked }}>
                                    <ConfigForm jobId={job.id} approvals={approvalOptions} initial={c} />
                                  </Sheet>
                                  <ConfirmDelete jobId={job.id} table="approval_configs" rowId={c.id} label="row" disabled={locked} consequence={usedBy.length ? `Unassigns ${usedBy.join(", ")}` : undefined} />
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : <p className="text-sm text-ink-2">No rating rows yet. Add the row this job uses</p>}
                      <div>{configSheet(a.id)}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {/* permit package */}
          <Panel>
            <PanelHeader title="Permit package" />
            <p className="border-t border-line px-5 pt-4 text-sm text-ink-2">What the city needs besides the product approvals</p>
            <ul className="divide-y divide-line">
              <li className="flex items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium">Signed contract</div>
                  <div className="text-xs text-ink-2">{job.contract_signed_confirmed ? "Confirmed" : "Not confirmed yet"}</div>
                </div>
                <div className="flex items-center gap-2">
                  {current && contractFinding ? <VerdictBadge outcome={contractFinding.outcome} /> : null}
                  <ContractToggle jobId={job.id} signed={job.contract_signed_confirmed} disabled={locked} />
                </div>
              </li>
              {packageFindings.filter((f) => f.rule_id !== "CONTRACT_SIGNED").map((f, i) => {
                const pending = f.outcome === "fail" && PENDING_CODES.has(f.message_code);
                const fix = f.outcome !== "pass" && !pending ? describeFix(f.message_code, f.params) : null;
                return (
                  <li key={i} className={cn("flex items-start justify-between gap-3 px-5 py-4", stale && "border-l-2 border-line-strong")}>
                    <span className="text-sm text-ink">
                      {describeFinding(f.message_code, f.params)}
                      {fix ? <span className="block text-xs text-ink-2">{fix}</span> : null}
                    </span>
                    {pending ? <PendingBadge /> : <VerdictBadge outcome={f.outcome} />}
                  </li>
                );
              })}
              {!latestRun ? <li className="px-5 py-4 text-xs text-ink-2">License and insurance results appear after you run checks</li> : null}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
