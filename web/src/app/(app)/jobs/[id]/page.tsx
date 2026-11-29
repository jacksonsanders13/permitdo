import Link from "next/link";
import { notFound } from "next/navigation";
import { Elevation } from "@/components/elevation";
import { PendingBadge, StatusBadge, VerdictBadge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import type { Outcome } from "@/domain/rules/types";
import { cn } from "@/lib/cn";
import { requireCompany } from "@/lib/company";
import { todayInFlorida } from "@/lib/dates";
import { approvalKey, loadJob, type FindingRow } from "@/lib/job";
import { describeFinding, describeFix } from "@/lib/messages";
import { ApprovalForm, AssignConfig, ConfigForm, ConfirmDelete, ContractToggle, OpeningForm, RunChecksButton } from "./job-forms";

const severity: Record<Outcome, number> = { pass: 0, warn: 1, engineer: 2, fail: 3 };
const worst = (os: Outcome[]) => os.reduce<Outcome>((w, o) => (severity[o] > severity[w] ? o : w), "pass");
const fmtDate = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "No date");
const n = (v: number) => Number(v).toString();
const plural = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
/** License verification is PermitDo's job, not the contractor's: shown as pending, not as a fail. */
const PENDING_CODES = new Set(["LICENSE_NOT_VERIFIED", "LICENSE_VERIFICATION_STALE"]);

// Per-user page: it must check the session before showing anything, so it can't be an instant
// (prerendered) navigation. Documented opt-out; loading.tsx shows a skeleton meanwhile.
export const instant = false;

function Problem({ f, stale }: { f: FindingRow; stale?: boolean }) {
  const fix = describeFix(f.message_code, f.params);
  return (
    <li className={cn("text-[13px] leading-snug", stale && "opacity-60")}>
      <span className={f.outcome === "fail" ? "text-fail-ink" : "text-eng-ink"}>{describeFinding(f.message_code, f.params)}</span>
      {fix ? <span className="block text-ink-2">{fix}</span> : null}
    </li>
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
  const approvalById = new Map(approvals.map((a) => [a.id, a]));
  const approvalName = (a: (typeof approvals)[number]) => `${a.source === "fl_pa" ? "FL" : "NOA"} ${a.number}${a.revision ? `-${a.revision}` : ""}`;
  const configOptions = configs.map((c) => {
    const a = approvalById.get(c.product_approval_id);
    return { id: c.id, label: `${a ? approvalName(a) : "?"}: ${c.label}` };
  });
  const approvalOptions = approvals.map((a) => ({ id: a.id, label: approvalName(a) }));

  // ---------------------------------------------------------------- results
  // Findings from the last run stay visible when the job has changed since, dimmed and labelled
  // "from the last check", so you can see what you're fixing (UTA FRC-004).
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
  const pendingFindings = packageFindings.filter((f) => f.outcome === "fail" && PENDING_CODES.has(f.message_code));
  const packageBlockers = packageFindings.filter((f) => f.outcome === "fail" && !PENDING_CODES.has(f.message_code));
  const count = (o: Outcome) => rows.filter((r) => r.outcome === o).length;

  // ---------------------------------------------------------------- setup (UTA CRT-002: show the real order of work)
  const steps = [
    { done: approvals.length > 0, label: "Add the product approval (NOA)" },
    { done: configs.length > 0, label: "Add the rating row this job uses" },
    { done: openings.length > 0, label: "Add each window and door" },
  ];
  const setupStep = steps.findIndex((s) => !s.done); // -1 = set up
  const runReason = setupStep === -1 ? undefined : "Finish the setup steps first.";

  // ---------------------------------------------------------------- verdict (UTA CRT-001: name every blocker)
  let verdict: string;
  let verdictDetail: string | null = null;
  if (setupStep !== -1) verdict = "Set up the job, then run checks.";
  else if (!latestRun) verdict = "Ready to check. Run checks to see if every opening matches its NOA.";
  else if (!current) verdict = "Something changed since the last check. Run checks again.";
  else {
    const openingIssues = count("fail") + count("engineer");
    const toFix: string[] = [];
    if (count("fail")) toFix.push(plural(count("fail"), "opening fails", "openings fail"));
    if (count("engineer")) toFix.push(plural(count("engineer"), "opening needs an engineer", "openings need an engineer"));
    for (const f of packageBlockers) toFix.push(f.rule_id === "CONTRACT_SIGNED" ? "the signed contract isn't confirmed" : describeFinding(f.message_code, f.params).toLowerCase());
    if (openingIssues === 0 && packageBlockers.length === 0) {
      verdict = pendingFindings.length ? `All ${openings.length} openings pass. Waiting on PermitDo to verify your license.` : `All ${openings.length} openings pass. This job is ready for its permit package.`;
    } else {
      verdict = `${openings.length - openingIssues} of ${openings.length} openings pass.`;
      verdictDetail = `To fix: ${toFix.join("; ")}.${pendingFindings.length ? " PermitDo is also verifying your license." : ""}`;
    }
  }

  const openingSheet = (
    <Sheet title="Add an opening" description="Use the mark from the plans and the required pressures from the wind calc." trigger="Add opening" triggerProps={{ intent: setupStep === 2 ? "primary" : "secondary", disabled: locked }}>
      <OpeningForm jobId={job.id} configs={configOptions} />
    </Sheet>
  );
  const approvalSheet = (
    <Sheet title="Add a product approval" description="A Miami-Dade NOA or a Florida Product Approval, as printed on its first page." trigger="Add approval" triggerProps={{ intent: setupStep === 0 ? "primary" : "secondary", disabled: locked }}>
      <ApprovalForm jobId={job.id} />
    </Sheet>
  );
  const configSheet = (approvalId?: string, primary = false) => (
    <Sheet title="Add a rating row" description="One row from the approval's design pressure table." trigger="Add rating row" triggerProps={{ intent: primary ? "primary" : "secondary", disabled: locked || approvals.length === 0 }}>
      <ConfigForm jobId={job.id} approvals={approvalOptions} approvalId={approvalId} />
    </Sheet>
  );
  const staleNote = !current && latestRun ? <span className="text-xs text-ink-2">From the last check</span> : null;

  return (
    <div className="flex flex-col gap-6">
      {/* header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link href="/" className="text-sm text-ink-2 hover:text-ink">Jobs</Link>
          <h1 className="display mt-1 text-[32px] text-ink sm:text-[40px]">{job.address_line}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2">
            <StatusBadge value={job.status} />
            <span>{job.city} {job.zip}</span>
            <span>{job.jurisdictions?.name}</span>
          </div>
        </div>
        <RunChecksButton jobId={job.id} disabled={locked || setupStep !== -1} reason={runReason} />
      </div>

      {/* guided setup */}
      {setupStep !== -1 && !locked ? (
        <section className="rounded-2xl border border-line bg-surface px-5 py-5" aria-label="Set up this job">
          <h2 className="display text-[22px]">Set up this job</h2>
          <p className="mt-1 text-sm text-ink-2">Each window and door is checked against a row of its NOA, so add them in this order.</p>
          <ol className="mt-4 grid gap-3 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={i} className={cn("flex flex-col gap-3 rounded-xl border p-4", i === setupStep ? "border-brand bg-brand-tint/40" : "border-line")}>
                <div className="flex items-start gap-3">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold", s.done ? "bg-pass text-white" : i === setupStep ? "bg-brand text-white" : "bg-ground text-ink-2")} aria-hidden="true">
                    {s.done ? "✓" : i + 1}
                  </span>
                  <span className={cn("text-sm font-medium", s.done && "text-ink-2 line-through")}>{s.label}</span>
                </div>
                {i === setupStep ? (i === 0 ? approvalSheet : i === 1 ? configSheet(approvals[0]?.id, true) : openingSheet) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* elevation + verdict */}
      <section className="rounded-2xl border border-line bg-surface px-5 py-6">
        <Elevation openings={rows.map((r) => ({ mark: r.o.mark, type: r.o.opening_type, widthIn: Number(r.o.width_in), heightIn: Number(r.o.height_in), units: r.o.unit_count, outcome: r.outcome }))} />
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-[18px] leading-snug font-semibold text-ink">{verdict}</p>
          {verdictDetail ? <p className="mt-1 text-sm text-ink-2">{verdictDetail}</p> : null}
          {latestRun ? (
            <p className="mt-1 text-xs text-ink-2">
              Last checked {new Date(latestRun.ran_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
            </p>
          ) : null}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* openings */}
        <section className="min-w-0 rounded-2xl border border-line bg-surface">
          <header className="flex h-14 items-center justify-between gap-4 px-5">
            <h2 className="display text-[22px]">Openings</h2>
            {openingSheet}
          </header>
          {openings.length === 0 ? (
            <p className="border-t border-line px-5 py-8 text-sm text-ink-2">No openings yet. Add each window and door you&apos;re replacing.</p>
          ) : (
            <>
              {/* phone: one card per opening (UTA FRC-006) */}
              <ul className="divide-y divide-line border-t border-line md:hidden">
                {rows.map(({ o, outcome, problems, approvalProblem }) => (
                  <li key={o.id} className="flex flex-col gap-3 px-5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold">{o.mark} <span className="font-normal text-ink-2">{o.opening_type}{o.unit_count > 1 ? `, ${o.unit_count} units mulled` : ""}</span></div>
                        <div className="num text-sm text-ink-2">{n(o.width_in)} × {n(o.height_in)} in, required +{n(o.required_pos_psf)} / −{n(o.required_neg_psf)} psf</div>
                      </div>
                      {outcome ? <VerdictBadge outcome={outcome} /> : null}
                    </div>
                    <AssignConfig jobId={job.id} openingId={o.id} mark={o.mark} current={o.approval_config_id} configs={configOptions} disabled={locked} />
                    {problems.length || approvalProblem ? (
                      <ul className="flex flex-col gap-1.5 rounded-lg bg-ground px-3 py-2">
                        {staleNote}
                        {problems.map((p, i) => <Problem key={i} f={p} stale={!current} />)}
                        {approvalProblem ? <li className={cn("text-[13px] text-ink-2", !current && "opacity-60")}>Its NOA has a problem. See Product approvals.</li> : null}
                      </ul>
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
                  {rows.map(({ o, outcome, problems, approvalProblem }) => (
                    <tbody key={o.id} className="border-t border-line">
                      <tr>
                        <td className="px-5 py-3 align-middle">
                          <div className="font-semibold text-ink">{o.mark}</div>
                          <div className="text-xs text-ink-2">{o.opening_type}{o.unit_count > 1 ? `, ${o.unit_count} units mulled` : ""}</div>
                        </td>
                        <td className="num px-3 py-3 align-middle whitespace-nowrap">
                          <div>{n(o.width_in)} × {n(o.height_in)} in</div>
                          <div className="text-xs text-ink-2">+{n(o.required_pos_psf)} / −{n(o.required_neg_psf)} psf</div>
                        </td>
                        <td className="px-3 py-3 align-middle">
                          <AssignConfig jobId={job.id} openingId={o.id} mark={o.mark} current={o.approval_config_id} configs={configOptions} disabled={locked} />
                        </td>
                        <td className="px-3 py-3 align-middle">
                          {outcome ? <VerdictBadge outcome={outcome} /> : <span className="text-xs whitespace-nowrap text-ink-2">{latestRun ? "Out of date" : "Not checked"}</span>}
                        </td>
                        <td className="px-5 py-3 text-right align-middle whitespace-nowrap">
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
                          <td colSpan={5} className="px-5 pb-3">
                            <ul className="flex flex-col gap-1.5 rounded-lg bg-ground px-3 py-2">
                              {staleNote}
                              {problems.map((p, i) => <Problem key={i} f={p} stale={!current} />)}
                              {approvalProblem ? <li className={cn("text-[13px] text-ink-2", !current && "opacity-60")}>Its NOA has a problem. See Product approvals.</li> : null}
                            </ul>
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  ))}
                </table>
              </div>
            </>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          {/* product approvals: each NOA's own problems are shown once, here (UTA FRC-008) */}
          <section className="rounded-2xl border border-line bg-surface">
            <header className="flex h-14 items-center justify-between gap-3 px-5">
              <h2 className="display text-[22px]">Product approvals</h2>
              {approvalSheet}
            </header>
            {approvals.length === 0 ? (
              <p className="border-t border-line px-5 py-8 text-sm text-ink-2">Add the NOA for each product you&apos;re installing.</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {approvals.map((a) => {
                  const rowsFor = configs.filter((c) => c.product_approval_id === a.id);
                  const issues = findingsForApproval(approvalKey(a)).filter((f) => f.outcome !== "pass");
                  const users = rows.filter((r) => r.approval?.id === a.id).map((r) => r.o.mark);
                  const unassignsOnDelete = openings.filter((o) => rowsFor.some((c) => c.id === o.approval_config_id)).map((o) => o.mark);
                  return (
                    <li key={a.id} className="flex flex-col gap-3 px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold">{approvalName(a)}</div>
                          <div className="text-xs text-ink-2">{[a.manufacturer, a.product_name].filter(Boolean).join(", ") || "Manufacturer not entered"}</div>
                          <div className="num mt-1 text-xs text-ink-2">
                            {a.expires_on && a.expires_on < today ? <span className="font-semibold text-fail-ink">Expired {fmtDate(a.expires_on)}.</span> : <>Expires {fmtDate(a.expires_on)}.</>}{" "}
                            {a.hvhz_approved ? "HVHZ approved." : <span className="font-semibold text-fail-ink">Not HVHZ approved.</span>} {a.code_edition_year ? `FBC ${a.code_edition_year}.` : ""}
                          </div>
                          {users.length ? <div className="mt-1 text-xs text-ink-2">Used by {users.join(", ")}</div> : null}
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
                      {issues.length ? (
                        <ul className="flex flex-col gap-1.5 rounded-lg bg-ground px-3 py-2">
                          {staleNote}
                          {issues.map((f, i) => <Problem key={i} f={f} stale={!current} />)}
                        </ul>
                      ) : null}
                      {rowsFor.length ? (
                        <ul className="flex flex-col gap-1.5">
                          {rowsFor.map((c) => {
                            const usedBy = openings.filter((o) => o.approval_config_id === c.id).map((o) => o.mark);
                            return (
                              <li key={c.id} className="flex items-start justify-between gap-2 rounded-lg bg-ground px-3 py-2 text-xs">
                                <div className="min-w-0">
                                  <div className="font-medium text-ink">{c.label}</div>
                                  <div className="num text-ink-2">Up to {n(c.max_width_in)} × {n(c.max_height_in)} in, rated +{n(c.rated_pos_psf)} / −{n(c.rated_neg_psf)} psf{c.mullion_covered ? ", mullions covered" : ""}</div>
                                </div>
                                <div className="flex shrink-0 items-center">
                                  <Sheet title="Edit rating row" trigger="Edit" triggerProps={{ intent: "quiet", disabled: locked, className: "h-7" }}>
                                    <ConfigForm jobId={job.id} approvals={approvalOptions} initial={c} />
                                  </Sheet>
                                  <ConfirmDelete jobId={job.id} table="approval_configs" rowId={c.id} label="row" disabled={locked} consequence={usedBy.length ? `Unassigns ${usedBy.join(", ")}` : undefined} />
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : <p className="text-xs text-ink-2">No rating rows yet. Add the row this job uses.</p>}
                      <div>{configSheet(a.id)}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* package */}
          <section className="rounded-2xl border border-line bg-surface">
            <header className="flex h-14 items-center px-5">
              <h2 className="display text-[22px]">Package</h2>
            </header>
            <ul className="divide-y divide-line border-t border-line">
              <li className="flex items-center justify-between gap-3 px-5 py-3">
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
                  <li key={i} className={cn("flex items-start justify-between gap-3 px-5 py-3", !current && "opacity-60")}>
                    <span className="text-sm text-ink">
                      {describeFinding(f.message_code, f.params)}
                      {fix ? <span className="block text-xs text-ink-2">{fix}</span> : null}
                    </span>
                    {pending ? <PendingBadge /> : <VerdictBadge outcome={f.outcome} />}
                  </li>
                );
              })}
              {!latestRun ? <li className="px-5 py-3 text-xs text-ink-2">License and insurance results appear after you run checks.</li> : null}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
