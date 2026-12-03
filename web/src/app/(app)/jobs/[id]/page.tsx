import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Elevation } from "@/components/elevation";
import { isDoorMark, MarkTag } from "@/components/mark-tag";
import { PendingBadge, StatusBadge, VerdictBadge } from "@/components/ui/badge";
import { Panel, PanelEmpty, PanelHeader } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import type { Outcome } from "@/domain/rules/types";
import { cn } from "@/lib/cn";
import { requireCompany } from "@/lib/company";
import { todayInFlorida } from "@/lib/dates";
import { approvalKey, loadJob, type FindingRow } from "@/lib/job";
import { describeFinding, describeFix } from "@/lib/messages";
import { supabaseServer } from "@/lib/supabase/server";
import { aiConfigured } from "@/lib/ai/client";
import { loadLifecycle } from "@/lib/lifecycle";
import { companyEntitlements, proPermitsThisMonth } from "@/lib/plan";
import { permitPaid } from "@/lib/permits";
import { permitPriceLabel } from "@/domain/plans";
import { formFor } from "@/domain/forms/application";
import { StartBuiltin } from "../../fill/start";
import { ActivityPanel, CityPanel, DocumentsPanel, EngineerPanel, PackagePanel, ProposalsPanel } from "./lifecycle-panels";
import { jobVerdict, packageBlocker, PENDING_CODES } from "@/lib/verdict";
import { ApprovalForm, AssignConfig, ConfigForm, ConfirmDelete, ContractToggle, JobDetailsForm, OpeningForm, RunChecksButton, UseRowButton, type ConfigOption } from "./job-forms";

const severity: Record<Outcome, number> = { pass: 0, warn: 1, engineer: 2, fail: 3 };
const worst = (os: Outcome[]) => os.reduce<Outcome>((w, o) => (severity[o] > severity[w] ? o : w), "pass");
const fmtDate = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "no date");
const n = (v: number) => Number(v).toString();
const plural = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/**
 * Row actions (Edit, Delete) appear on hover or keyboard focus with a mouse, so ~40 buttons don't
 * crowd the page; touch screens always show them. An armed delete (its form) stays visible.
 */
const reveal = "transition-opacity duration-150 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 pointer-fine:has-[form]:opacity-100";

// Per-user page: it must check the session before showing anything, so it can't be an instant
// (prerendered) navigation. Documented opt-out; loading.tsx shows a skeleton meanwhile.
export const instant = false;

/** The tab title names the job, so a contractor can find it among open tabs. */
export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const { id } = await params;
  const supabase = await supabaseServer();
  const { data } = await supabase.from("jobs").select("address_line").eq("id", id).maybeSingle();
  return { title: data?.address_line ?? "Job" };
}

/**
 * A finding and what to do about it. `brief` shows the finding alone (the fix lives with the opening).
 * Problem and fix differ by colour on screen, so screen readers get the words "Problem" and "Fix".
 */
function Problem({ f, brief = false }: { f: FindingRow; brief?: boolean }) {
  const fix = brief ? null : describeFix(f.message_code, f.params);
  return (
    <li className="text-sm leading-snug">
      <span className={f.outcome === "fail" ? "text-fail-ink" : "text-eng-ink"}><span className="sr-only">Problem: </span>{describeFinding(f.message_code, f.params)}</span>
      {fix ? <span className="block text-ink-2"><span className="sr-only">Fix: </span>{fix}</span> : null}
    </li>
  );
}

/** Stale results keep full contrast; they get a dashed outline and a label instead of fading. */
function ProblemList({ stale, children }: { stale: boolean; children: React.ReactNode }) {
  return (
    <ul className={cn("flex flex-col gap-2 rounded-lg bg-ground px-3 py-2", stale && "border border-dashed border-line-strong")}>
      {stale ? <li className="text-xs text-ink-2">From the last check</li> : null}
      {children}
    </ul>
  );
}

/** One link to an opening's row: the table on wider screens, its card on phones. */
function JumpLink({ id, children }: { id: string; children: React.ReactNode }) {
  const cls = "text-sm font-medium text-brand-deep underline underline-offset-2 hover:text-brand";
  return (
    <>
      <a href={`#opening-${id}-m`} className={cn(cls, "md:hidden")}>{children}</a>
      <a href={`#opening-${id}`} className={cn(cls, "hidden md:inline")}>{children}</a>
    </>
  );
}

export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const { supabase, companyId, role } = await requireCompany();
  const data = await loadJob(supabase, id);
  if (!data) notFound();
  const { job, approvals, configs, openings, latestRun, findings } = data;
  const [life, plan, members, jobPaid, proUsed] = await Promise.all([
    loadLifecycle(supabase, id),
    companyEntitlements(supabase, companyId),
    supabase.rpc("company_members", { p_company: companyId }),
    permitPaid(supabase, { type: "job", id }),
    proPermitsThisMonth(supabase, companyId),
  ]);
  const voiceForm = formFor(job.jurisdictions?.code ?? "");
  const isQualifier = role === "qualifier";
  const memberNames = new Map(((members.data ?? []) as { user_id: string; email: string }[]).map((m) => [m.user_id, m.email]));
  // Documents can still be added after filing (comment letters, engineer letters); only closed jobs are read-only.
  const docsLocked = ["closed", "cancelled"].includes(job.status);
  const aiReady = aiConfigured() && plan.ai;
  const aiNote = !aiConfigured() ? "AI reading isn't set up on this server yet, so enter values by hand." : null;

  const locked = ["approved", "filed", "issued", "closed", "cancelled"].includes(job.status);
  const today = todayInFlorida();
  const current = !!latestRun && latestRun.job_version === job.version;
  const stale = !!latestRun && !current;
  const approvalById = new Map(approvals.map((a) => [a.id, a]));
  const approvalName = (a: (typeof approvals)[number]) => `${a.source === "fl_pa" ? "FL" : "NOA"} ${a.number}${a.revision ? `-${a.revision}` : ""}`;
  const configOptions: ConfigOption[] = configs.map((c) => {
    const a = approvalById.get(c.product_approval_id);
    return {
      id: c.id,
      approval: a ? approvalName(a) : "Approval",
      row: c.label,
      spec: `up to ${n(c.max_width_in)} × ${n(c.max_height_in)} in, +${n(c.rated_pos_psf)} / −${n(c.rated_neg_psf)} psf`,
    };
  });
  const approvalOptions = approvals.map((a) => ({ id: a.id, label: approvalName(a) }));
  // Rows that fit an opening: a picking aid only, the verdict still comes from Run checks. A row only
  // counts if its approval is usable (not expired, marked HVHZ, NOA has its expiry) and is for the same
  // kind of product (door rows for doors, window rows for windows), lowest adequate rating first.
  const usable = (a: (typeof approvals)[number]) => a.hvhz_approved && !(a.expires_on && a.expires_on < today) && (a.source !== "miami_dade_noa" || !!a.expires_on);
  const doorProduct = (a: (typeof approvals)[number]) => /door/i.test(`${a.product_name ?? ""}`);
  const meetsFor = (o: (typeof openings)[number]) =>
    configs
      .filter((c) => {
        const a = approvalById.get(c.product_approval_id);
        return (
          !!a && usable(a) && doorProduct(a) === isDoorMark(o.mark, o.opening_type) &&
          Number(o.width_in) / Math.max(1, o.unit_count) <= Number(c.max_width_in) &&
          Number(o.height_in) <= Number(c.max_height_in) &&
          Number(c.rated_pos_psf) >= Number(o.required_pos_psf) &&
          Number(c.rated_neg_psf) >= Number(o.required_neg_psf) &&
          (o.unit_count <= 1 || c.mullion_covered)
        );
      })
      .sort((x, y) => Number(x.rated_neg_psf) - Number(y.rated_neg_psf))
      .map((c) => c.id);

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
      // The approval's blocking problems, shown in the row itself rather than "see the NOA".
      // Its Review notes stay with the approval (and in the verdict's notes line), not repeated here.
      approvalProblems: viaApproval.filter((f) => f.outcome === "fail" || f.outcome === "engineer").sort((x, y) => severity[y.outcome] - severity[x.outcome]),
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
  // The strip guides the job up to its first check. After that, the verdict's to-fix list is the to-do list.
  const showSetup = !locked && !latestRun;
  // One primary per screen: the strip owns it for the first three steps, then Run checks does.
  const stripOwnsPrimary = showSetup && setupStep >= 0 && setupStep <= 2;

  // ---------------------------------------------------------------- verdict (shared with the Run checks toast)
  let headline: string;
  let detail: string | null = null;
  let notes: string[] = [];
  let ready = false;
  if (!canCheck) headline = "Set up the job, then run checks";
  else if (!latestRun) {
    headline = "Ready to check";
    // Say what the page already knows, so the first bad news isn't a surprise.
    const expiredInUse = approvals.filter((a) => a.expires_on && a.expires_on < today && rows.some((r) => r.approval?.id === a.id));
    if (expiredInUse.length) detail = `${expiredInUse.map((a) => `${approvalName(a)} expired ${fmtDate(a.expires_on)}`).join(", ")}, so openings that use it will fail`;
  } else if (stale) {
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
    ({ headline, ready, notes } = v);
    // When ready, any Review notes already show on their own line below; don't repeat them here.
    if (ready && !notes.length) detail = v.detail;
  }

  // The to-fix list: every blocker, in page order, each one linked to where it's fixed.
  const fixList =
    current && !ready
      ? [
          ...rows
            .filter((r) => r.outcome === "fail" || r.outcome === "engineer")
            .map((r) => {
              const f = [...r.problems, ...r.approvalProblems].find((x) => x.outcome === r.outcome) ?? r.problems[0] ?? r.approvalProblems[0];
              // The one-click fix: the lowest-rated usable row that fits, if it isn't the one already assigned.
              const pick = meetsFor(r.o).find((id) => id !== r.o.approval_config_id);
              const c = pick ? configs.find((x) => x.id === pick) : undefined;
              const ca = c ? approvalById.get(c.product_approval_id) : undefined;
              const suggest = c ? { id: c.id, label: `Use the row rated +${n(c.rated_pos_psf)} / −${n(c.rated_neg_psf)} psf`, detail: `${c.label}${ca ? `, ${approvalName(ca)}` : ""}. Then run checks.` } : null;
              return { key: r.o.id, opening: r.o, text: f ? describeFinding(f.message_code, f.params) : "Needs attention", fix: f ? describeFix(f.message_code, f.params) : null, suggest };
            }),
          ...packageFindings
            .filter((f) => f.outcome === "fail" && !PENDING_CODES.has(f.message_code))
            .map((f) => ({ key: f.message_code, opening: null, text: sentence(packageBlocker[f.message_code] ?? "Sort out the permit package"), fix: null, suggest: null, contract: f.rule_id === "CONTRACT_SIGNED" })),
        ]
      : [];
  const contractInList = fixList.some((x) => "contract" in x && x.contract);
  // Phone bar: the counts behind the verdict, not the headline again (it's already on screen).
  const barText = fixList.length
    ? [
        count("fail") ? `${count("fail")} fail` : "",
        count("engineer") ? `${count("engineer")} engineer` : "",
        ...fixList.filter((x) => !x.opening).map((x) => x.text.toLowerCase()),
      ].filter(Boolean).join(", ")
    : headline;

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
    <Sheet
      title="Add a rating row"
      description="A rating row is one line of the NOA's design pressure table: the largest size it covers and the pressures it's rated for. Each window and door is checked against the row you pick."
      trigger="Add rating row"
      triggerProps={{ intent: primary ? "primary" : "secondary", disabled: locked || approvals.length === 0 }}
    >
      <ConfigForm jobId={job.id} approvals={approvalOptions} approvalId={approvalId} />
    </Sheet>
  );
  const runChecks = (className?: string) => (
    // Once the job passes, the next step (build, approve, file) owns the primary button.
    <RunChecksButton jobId={job.id} disabled={locked || !canCheck} reason={canCheck ? undefined : "Finish the first three setup steps"} secondary={stripOwnsPrimary || (current && ready)} className={className} />
  );

  // ---------------------------------------------------------------- package: can it be built, and if not, why
  const anyFail = current && findings.some((f) => f.outcome === "fail");
  const engineerOpen = life.engineerItems.some((e) => e.status !== "resolved");
  const hasDraft = life.packages[0]?.status === "draft";
  const canBuild = job.status === "checked" && current && !anyFail && !engineerOpen && !hasDraft;
  const buildBlocker =
    job.status !== "checked" || hasDraft || !latestRun
      ? null
      : !current
        ? "Something changed since the last check. Run checks again, then build the package."
        : anyFail
          ? "Fix what's failing above and run checks again, then build the package."
          : engineerOpen
            ? "Attach each engineer's letter and have the license holder acknowledge it, then build the package."
            : null;
  const markById = new Map(openings.map((o) => [o.id, { mark: o.mark, type: o.opening_type }]));

  return (
    <div className="flex flex-col gap-6">
      {/* header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link href="/jobs" className="text-sm text-ink-2 hover:text-ink">Jobs</Link>
          <h1 className="display mt-1 text-[32px] sm:text-[40px]">{job.address_line}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2">
            <StatusBadge value={job.status} />
            <span>{job.city} {job.zip}</span>
            <span>{job.jurisdictions?.name}</span>
            <span>{job.owner_name ? `Owner ${job.owner_name}` : "Owner not entered"}</span>
            <Sheet title="Job details" description="The permit application asks for these. They print on the application field sheet in the package." trigger="Edit details" triggerProps={{ intent: "quiet", size: "sm", disabled: locked }}>
              <JobDetailsForm job={job} />
            </Sheet>
          </div>
          {voiceForm ? (
            <div className="mt-3">
              <StartBuiltin formId={voiceForm.id} jobId={job.id} label="Fill the application by voice" />
            </div>
          ) : null}
        </div>
        {/* Phones get Run checks in the sticky bar at the bottom instead. */}
        {runChecks("hidden flex-col items-end gap-1 md:flex")}
      </div>

      {/* guided setup, until the first check */}
      {showSetup ? (
        <Panel label="Set up this job" className="self-stretch px-5 py-5">
          <h2 className="display text-[22px]">Set up this job</h2>
          <p className="mt-1 text-sm text-ink-2">Each window and door is checked against one row of its NOA, so work in this order</p>
          <ol className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {steps.map((s, i) => (
              <li key={i} className={cn("flex flex-col items-start gap-3 rounded-xl p-4", i === setupStep ? "bg-brand-tint" : "bg-ground")}>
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
                    // Optional before checking, so it doesn't take the primary from Run checks.
                    : <ContractToggle jobId={job.id} signed={false} disabled={locked} />
                  : null}
                {i === 2 && s.done ? openingSheet(false, "Add another") : null}
              </li>
            ))}
          </ol>
          {setupStep === -1 ? <p className="mt-4 text-sm text-ink-2">All set. Add any remaining windows and doors, then run checks</p> : null}
        </Panel>
      ) : null}

      {/* elevation + verdict: the one bright moment */}
      <Panel className="self-stretch px-5 py-6">
        {/* Phones: a sideways strip at a readable scale instead of shrinking the tags to 6px. */}
        <div className="relative -mx-5 md:mx-0">
          <div className="overflow-x-auto px-5 md:overflow-visible md:px-0">
            <div className={cn(openings.length > 2 && "min-w-[560px] md:min-w-0")}>
              <Elevation openings={rows.map((r) => ({ mark: r.o.mark, type: r.o.opening_type, widthIn: Number(r.o.width_in), heightIn: Number(r.o.height_in), units: r.o.unit_count, outcome: r.outcome }))} />
            </div>
          </div>
          {/* phones: the strip scrolls, so say so and fade the edge it continues past */}
          {openings.length > 2 ? <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-surface to-transparent md:hidden" /> : null}
        </div>
        {openings.length > 2 ? <p className="mt-2 text-xs text-ink-2 md:hidden">Swipe the drawing to see all {openings.length} openings</p> : null}
        <div className="mt-5 border-t border-line pt-4">
          <p className={cn("text-lg leading-snug font-semibold", ready ? "text-pass-ink" : "text-ink")}>{headline}</p>
          {detail ? <p className="mt-1 text-sm text-ink-2">{detail}</p> : null}
          {fixList.length ? (
            <ol aria-label="To fix" className="mt-3 flex flex-col divide-y divide-line">
              {fixList.map((x) => (
                <li key={x.key} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                  <div className="flex min-w-0 items-start gap-3">
                    
                    {x.opening ? <MarkTag mark={x.opening.mark} type={x.opening.opening_type} /> : null}
                    <p className="min-w-0 text-sm leading-snug">
                      <span className="text-ink"><span className="sr-only">Problem: </span>{x.text}</span>
                      {x.fix ? <span className="block text-ink-2"><span className="sr-only">Fix: </span>{x.fix}</span> : null}
                      {/* the jump sits with its sentence, not across the page */}
                      {x.opening ? <span className="mt-1 block"><JumpLink id={x.opening.id}>Go to {x.opening.mark}</JumpLink></span> : null}
                    </p>
                  </div>
                  {x.suggest || ("contract" in x && x.contract) ? (
                    <div className="shrink-0 pl-7 sm:pl-0">
                      {x.suggest && x.opening ? <UseRowButton jobId={job.id} openingId={x.opening.id} mark={x.opening.mark} configId={x.suggest.id} label={x.suggest.label} detail={x.suggest.detail} disabled={locked} /> : null}
                      {"contract" in x && x.contract ? <ContractToggle jobId={job.id} signed={false} disabled={locked} /> : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : null}
          {notes.length ? <p className="mt-3 text-sm text-ink-2">{notes.join(". ")}</p> : null}
          {latestRun ? (
            <p className="mt-2 text-xs text-ink-2">
              Last checked {new Date(latestRun.ran_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
            </p>
          ) : null}
        </div>
      </Panel>

      {/* after the checks, in the order the work happens */}
      <ProposalsPanel jobId={job.id} life={life} locked={locked} />
      <EngineerPanel jobId={job.id} companyId={companyId} life={life} marks={markById} isQualifier={isQualifier} locked={locked} />
      <PackagePanel jobId={job.id} jobStatus={job.status} jobVersion={job.version} life={life} canBuild={canBuild} buildBlocker={buildBlocker} isQualifier={isQualifier} today={today} permitPaid={jobPaid} priceLabel={permitPriceLabel(plan, proUsed)} />
      <CityPanel jobId={job.id} companyId={companyId} jobStatus={job.status} life={life} isQualifier={isQualifier} today={today} aiDrafts={aiReady} />

      {/* The openings table gets the full width until there is room for a side column (2xl). */}
      <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* openings */}
        <Panel>
          <PanelHeader title="Openings" action={openingSheet(false)} />
          {openings.length === 0 ? (
            <PanelEmpty>No openings yet. Add each window and door you&apos;re replacing</PanelEmpty>
          ) : (
            <>
              {/* phone: one card per opening */}
              <ul className="divide-y divide-line md:hidden">
                {rows.map(({ o, outcome, problems, approvalProblems }) => (
                  <li key={o.id} id={`opening-${o.id}-m`} className="flex scroll-mt-6 flex-col gap-3 px-5 py-4">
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
                    <AssignConfig jobId={job.id} openingId={o.id} mark={o.mark} current={o.approval_config_id} configs={configOptions} meets={meetsFor(o)} disabled={locked} />
                    {problems.length || approvalProblems.length ? (
                      <ProblemList stale={stale}>
                        {problems.map((p, i) => <Problem key={i} f={p} />)}
                        {approvalProblems.map((p, i) => <Problem key={`a${i}`} f={p} />)}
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
                      <th className="px-3 py-3 font-medium whitespace-nowrap">Size, required</th>
                      <th className="w-[40%] px-3 py-3 font-medium">Rating row</th>
                      <th className="px-3 py-3 font-medium">Result</th>
                      <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  {rows.map(({ o, outcome, problems, approvalProblems }) => (
                    <tbody key={o.id} id={`opening-${o.id}`} className="group scroll-mt-6 border-t border-line">
                      <tr>
                        <td className="px-5 py-4 align-top">
                          <div className="flex items-center gap-3">
                            <MarkTag mark={o.mark} type={o.opening_type} />
                            <span className="text-ink-2">{o.opening_type}{o.unit_count > 1 ? `, ${o.unit_count} mulled` : ""}</span>
                          </div>
                        </td>
                        <td className="num px-3 py-4 align-top whitespace-nowrap">
                          <div>{n(o.width_in)} × {n(o.height_in)} in</div>
                          <div className="text-xs text-ink-2">+{n(o.required_pos_psf)} / −{n(o.required_neg_psf)} psf</div>
                        </td>
                        <td className="px-3 py-4 align-top">
                          <AssignConfig jobId={job.id} openingId={o.id} mark={o.mark} current={o.approval_config_id} configs={configOptions} meets={meetsFor(o)} disabled={locked} />
                        </td>
                        <td className="px-3 py-4 align-top">
                          {outcome ? <VerdictBadge outcome={outcome} /> : <span className="text-xs whitespace-nowrap text-ink-2">{latestRun ? "Out of date" : "Not checked"}</span>}
                        </td>
                        <td className="px-5 py-3 text-right align-top whitespace-nowrap">
                          <div className={cn("flex items-center justify-end gap-1", reveal)}>
                            <Sheet title={`Edit ${o.mark}`} trigger="Edit" triggerProps={{ intent: "quiet", disabled: locked }}>
                              <OpeningForm jobId={job.id} configs={configOptions} initial={o} />
                            </Sheet>
                            <ConfirmDelete jobId={job.id} table="openings" rowId={o.id} label={o.mark} disabled={locked} />
                          </div>
                        </td>
                      </tr>
                      {problems.length || approvalProblems.length ? (
                        <tr>
                          <td colSpan={5} className="px-5 pb-4">
                            <ProblemList stale={stale}>
                              {problems.map((p, i) => <Problem key={i} f={p} />)}
                              {approvalProblems.map((p, i) => <Problem key={`a${i}`} f={p} />)}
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

        <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-2 2xl:grid-cols-1">
          <DocumentsPanel jobId={job.id} companyId={companyId} life={life} canRead={aiReady} aiNote={aiNote} locked={docsLocked} />
          {/* product approvals */}
          <Panel>
            <PanelHeader title="Product approvals" action={approvalSheet(false)} />
            {approvals.length === 0 ? (
              <PanelEmpty>Add the NOA for each product you&apos;re installing</PanelEmpty>
            ) : (
              <ul className="divide-y divide-line">
                {approvals.map((a) => {
                  const rowsFor = configs.filter((c) => c.product_approval_id === a.id);
                  const issues = findingsForApproval(approvalKey(a)).filter((f) => f.outcome !== "pass");
                  const blocking = issues.filter((f) => f.outcome === "fail" || f.outcome === "engineer");
                  const review = issues.filter((f) => f.outcome === "warn");
                  const users = rows.filter((r) => r.approval?.id === a.id).map((r) => r.o);
                  const unassignsOnDelete = openings.filter((o) => rowsFor.some((c) => c.id === o.approval_config_id)).map((o) => o.mark);
                  const expired = !!a.expires_on && a.expires_on < today;
                  return (
                    <li key={a.id} id={`approval-${a.id}`} className="group flex scroll-mt-6 flex-col gap-3 px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold">{approvalName(a)}</div>
                          <div className="text-sm text-ink-2">{[a.manufacturer, a.product_name].filter(Boolean).join(", ") || "Manufacturer not entered"}</div>
                          <div className="num mt-1 text-xs text-ink-2">
                            {expired ? <span className="font-semibold text-ink">Expired {fmtDate(a.expires_on)}</span> : <>Expires {fmtDate(a.expires_on)}</>}
                            {", "}
                            {a.hvhz_approved ? "HVHZ approved" : <span className="font-semibold text-ink">not marked HVHZ approved</span>}
                            {a.code_edition_year ? `, ${a.code_edition_year} code` : ""}
                          </div>
                          {users.length ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1">
                              <span className="mr-1 text-xs text-ink-2">Used by</span>
                              {users.map((o) => <MarkTag key={o.id} mark={o.mark} type={o.opening_type} />)}
                            </div>
                          ) : null}
                        </div>
                        <div className={cn("flex shrink-0 items-start gap-1", reveal)}>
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
                      {/* Blocking and Review findings kept apart, each under its own badge. */}
                      {blocking.length ? (
                        <div className="flex flex-col gap-1.5">
                          <VerdictBadge outcome={worst(blocking.map((f) => f.outcome))} className="self-start" />
                          <ProblemList stale={stale}>{blocking.map((f, i) => <Problem key={i} f={f} brief={users.length > 0} />)}</ProblemList>
                        </div>
                      ) : null}
                      {review.length ? (
                        <div className="flex flex-col gap-1.5">
                          <VerdictBadge outcome="warn" className="self-start" />
                          <ProblemList stale={stale}>{review.map((f, i) => <Problem key={i} f={f} />)}</ProblemList>
                        </div>
                      ) : null}
                      {rowsFor.length ? (
                        <ul className="flex flex-col gap-2">
                          {rowsFor.map((c) => {
                            const usedBy = openings.filter((o) => o.approval_config_id === c.id).map((o) => o.mark);
                            return (
                              <li key={c.id} className="group flex items-center justify-between gap-2 rounded-lg bg-ground px-3 py-2">
                                <div className="min-w-0 text-xs">
                                  <div className="font-medium text-ink">{c.label}</div>
                                  <div className="num text-ink-2">Up to {n(c.max_width_in)} × {n(c.max_height_in)} in, rated +{n(c.rated_pos_psf)} / −{n(c.rated_neg_psf)} psf{c.mullion_covered ? ", mullions covered" : ""}</div>
                                </div>
                                <div className={cn("flex shrink-0 items-center gap-1", reveal)}>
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
            <PanelHeader title="Contract, license and insurance" />
            <p className="px-5 text-sm text-ink-2">What the city needs besides the product approvals</p>
            <ul className="divide-y divide-line">
              <li className="flex flex-col gap-2 px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-medium">Signed contract</div>
                  {current && contractFinding ? <VerdictBadge outcome={contractFinding.outcome} /> : null}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-ink-2">{job.contract_signed_confirmed ? "Confirmed" : "Not confirmed yet"}</div>
                  {/* One contract control on screen: here, unless the setup strip or the to-fix list already shows it. */}
                  {job.contract_signed_confirmed || !(contractInList || (showSetup && setupStep === 3)) ? (
                    <ContractToggle jobId={job.id} signed={job.contract_signed_confirmed} disabled={locked} />
                  ) : null}
                </div>
              </li>
              {packageFindings.filter((f) => f.rule_id !== "CONTRACT_SIGNED").map((f, i) => {
                const pending = f.outcome === "fail" && PENDING_CODES.has(f.message_code);
                const fix = f.outcome !== "pass" && !pending ? describeFix(f.message_code, f.params) : null;
                return (
                  <li key={i} className="flex items-start justify-between gap-3 px-5 py-4">
                    <span className="text-sm text-ink">
                      {describeFinding(f.message_code, f.params)}
                      {fix ? <span className="block text-xs text-ink-2">{fix}</span> : null}
                      {stale ? <span className="block text-xs text-ink-2">From the last check</span> : null}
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

      <ActivityPanel events={life.audit} names={memberNames} />

      {/* phone: the verdict and Run checks stay within thumb reach */}
      <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 md:hidden">
        <p className={cn("min-w-0 text-sm leading-snug font-semibold", ready ? "text-pass-ink" : "text-ink")}>{barText}</p>
        {runChecks("shrink-0")}
      </div>
    </div>
  );
}
