import { notFound } from "next/navigation";
import { Banner, Button, Card, Field, inputCls, OutcomeChip } from "@/components/ui";
import type { Outcome } from "@/domain/rules/types";
import { requireCompany } from "@/lib/company";
import { approvalKey, loadJob } from "@/lib/job";
import { describeError, describeFinding } from "@/lib/messages";
import { addApproval, addConfig, addOpening, assignConfig, deleteRow, runChecks, setContractSigned } from "./actions";

const severity: Record<Outcome, number> = { pass: 0, warn: 1, engineer: 2, fail: 3 };
const worst = (os: Outcome[]) => os.reduce<Outcome>((w, o) => (severity[o] > severity[w] ? o : w), "pass");

export default async function JobPage({ params, searchParams }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const { error } = await searchParams;
  const { supabase } = await requireCompany();
  const data = await loadJob(supabase, id);
  if (!data) notFound();
  const { job, approvals, configs, openings, latestRun, findings } = data;

  const locked = ["approved", "filed", "issued", "closed", "cancelled"].includes(job.status);
  const runIsCurrent = !!latestRun && latestRun.job_version === job.version;
  const approvalById = new Map(approvals.map((a) => [a.id, a]));
  const configById = new Map(configs.map((c) => [c.id, c]));
  const configLabel = (cid: string | null) => {
    const c = cid ? configById.get(cid) : undefined;
    if (!c) return "—";
    const a = approvalById.get(c.product_approval_id);
    return `${a?.number ?? "?"} · ${c.label}`;
  };

  // Findings per opening = its own findings + those of the approval it uses.
  const approvalFindings = (key: string) => findings.filter((f) => (f.params.subject as { approvalKey?: string } | undefined)?.approvalKey === key);
  const openingResult = (o: (typeof openings)[number]) => {
    const c = o.approval_config_id ? configById.get(o.approval_config_id) : undefined;
    const a = c ? approvalById.get(c.product_approval_id) : undefined;
    const fs = [...findings.filter((f) => f.opening_id === o.id), ...(a ? approvalFindings(approvalKey(a)) : [])];
    return { outcome: fs.length ? worst(fs.map((f) => f.outcome)) : null, problems: fs.filter((f) => f.outcome !== "pass") };
  };
  const packageFindings = findings.filter((f) => (f.params.subject as { kind?: string } | undefined)?.kind === "package");
  const results = openings.map(openingResult);
  const tally = (o: Outcome) => results.filter((r) => r.outcome === o).length;
  const errText = describeError(error as string | undefined);

  return (
    <div className="flex flex-col gap-6">
      {/* ---------------------------------------------------------------- header + run */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-mute">{job.jurisdictions?.name} · HVHZ · FBC {job.jurisdiction_profiles?.current_code_edition_year}</p>
          <h1 className="text-3xl font-bold tracking-tight">{job.address_line}, {job.city}</h1>
        </div>
        <form action={runChecks} className="flex items-center gap-3">
          <input type="hidden" name="job_id" value={job.id} />
          <span className="text-sm text-mute">
            {latestRun ? (runIsCurrent ? "Checks are up to date" : "Facts changed since the last check") : "Not checked yet"}
          </span>
          <Button type="submit" disabled={locked}>Run checks</Button>
        </form>
      </div>
      {errText ? <Banner tone="error">{errText}</Banner> : null}
      {locked ? <Banner tone="info">This job is {job.status}; its facts are locked.</Banner> : null}

      {/* ---------------------------------------------------------------- results */}
      {latestRun ? (
        <Card title={runIsCurrent ? "Check results" : "Check results (out of date — run checks again)"}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([["pass", "Pass", "border-pass"], ["fail", "Fail", "border-fail"], ["engineer", "To engineer", "border-warn"], ["warn", "Check", "border-warn"]] as const).map(([o, label, cls]) => (
              <div key={o} className={`border-t-4 ${cls} pt-2`}>
                <div className="text-3xl font-bold leading-none">{tally(o)}</div>
                <div className="text-sm text-mute">{label} openings</div>
              </div>
            ))}
          </div>
          <ul className="mt-5 flex flex-col gap-2">
            {packageFindings.map((f, i) => (
              <li key={i} className="flex items-start gap-3 text-sm">
                <OutcomeChip outcome={f.outcome} />
                <span>{describeFinding(f.message_code, f.params)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-mute">Rule set fl-hvhz-openings-1.0.0 · checked by code, not AI · {new Date(latestRun.ran_at).toLocaleString("en-US", { timeZone: "America/New_York" })}</p>
        </Card>
      ) : null}

      {/* ---------------------------------------------------------------- openings */}
      <Card title={`Openings (${openings.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-mute">
                <th className="py-2 pr-3">Mark</th><th className="py-2 pr-3">Size (in)</th><th className="py-2 pr-3">Required +/−</th>
                <th className="py-2 pr-3">Product approval row</th><th className="py-2 pr-3">Result</th><th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {openings.map((o, i) => {
                const r = results[i];
                return (
                  <tr key={o.id} className="border-b border-line align-top">
                    <td className="py-3 pr-3"><div className="font-semibold">{o.mark}</div><div className="text-xs text-mute">{o.opening_type}</div></td>
                    <td className="py-3 pr-3 whitespace-nowrap tabular-nums">{Number(o.width_in)}×{Number(o.height_in)}{o.unit_count > 1 ? ` (${o.unit_count} units)` : ""}</td>
                    <td className="py-3 pr-3 whitespace-nowrap tabular-nums">+{Number(o.required_pos_psf)} / −{Number(o.required_neg_psf)}</td>
                    <td className="py-3 pr-3">
                      <form action={assignConfig} className="flex gap-2">
                        <input type="hidden" name="job_id" value={job.id} />
                        <input type="hidden" name="opening_id" value={o.id} />
                        <select name="approval_config_id" defaultValue={o.approval_config_id ?? ""} className={`${inputCls} h-9 text-sm`} disabled={locked} aria-label={`Approval row for ${o.mark}`}>
                          <option value="">— none —</option>
                          {configs.map((c) => <option key={c.id} value={c.id}>{configLabel(c.id)}</option>)}
                        </select>
                        <Button kind="ghost" type="submit" disabled={locked} className="h-9">Set</Button>
                      </form>
                    </td>
                    <td className="py-3 pr-3">
                      {r.outcome && runIsCurrent ? (
                        <div className="flex flex-col gap-1">
                          <OutcomeChip outcome={r.outcome} />
                          {r.problems.map((f, k) => <span key={k} className="text-xs text-mute">{describeFinding(f.message_code, f.params)}</span>)}
                        </div>
                      ) : <span className="text-xs text-mute">—</span>}
                    </td>
                    <td className="py-3">
                      <form action={deleteRow}>
                        <input type="hidden" name="job_id" value={job.id} /><input type="hidden" name="table" value="openings" /><input type="hidden" name="row_id" value={o.id} />
                        <Button kind="danger" type="submit" disabled={locked} aria-label={`Delete ${o.mark}`}>Delete</Button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!locked ? (
          <form action={addOpening} className="mt-5 grid gap-3 sm:grid-cols-4">
            <input type="hidden" name="job_id" value={job.id} />
            <Field label="Mark"><input name="mark" required placeholder="W1" pattern="[A-Za-z]{1,2}[0-9]{1,3}" className={inputCls} /></Field>
            <Field label="Type"><input name="opening_type" required placeholder="Single hung" className={inputCls} /></Field>
            <Field label="Width (in)" hint="37 1/2 is fine"><input name="width" required className={inputCls} /></Field>
            <Field label="Height (in)"><input name="height" required className={inputCls} /></Field>
            <Field label="Required +psf"><input name="required_pos_psf" required type="number" step="0.1" min="0" className={inputCls} /></Field>
            <Field label="Required −psf" hint="Enter as a positive number"><input name="required_neg_psf" required type="number" step="0.1" className={inputCls} /></Field>
            <Field label="Units" hint="2+ means mulled"><input name="unit_count" type="number" min="1" defaultValue="1" className={inputCls} /></Field>
            <Field label="Wind zone">
              <select name="wind_zone" className={inputCls}><option value="">—</option><option value="4">4 (interior)</option><option value="5">5 (corner)</option></select>
            </Field>
            <div className="sm:col-span-3">
              <Field label="Product approval row">
                <select name="approval_config_id" className={inputCls}>
                  <option value="">— assign later —</option>
                  {configs.map((c) => <option key={c.id} value={c.id}>{configLabel(c.id)}</option>)}
                </select>
              </Field>
            </div>
            <div className="flex items-end"><Button type="submit" className="w-full">Add opening</Button></div>
          </form>
        ) : null}
      </Card>

      {/* ---------------------------------------------------------------- approvals */}
      <Card title={`Product approvals (${approvals.length})`}>
        <div className="flex flex-col gap-4">
          {approvals.map((a) => (
            <div key={a.id} className="rounded-md border border-line p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{a.source === "fl_pa" ? "FL" : "NOA"} {a.number}{a.revision ? `-${a.revision}` : ""}</div>
                  <div className="text-sm text-mute">
                    {[a.manufacturer, a.product_name].filter(Boolean).join(" · ") || "—"} · expires {a.expires_on ?? "—"} · HVHZ {a.hvhz_approved ? "yes" : "no"} · FBC {a.code_edition_year ?? "?"}
                  </div>
                </div>
                <form action={deleteRow}>
                  <input type="hidden" name="job_id" value={job.id} /><input type="hidden" name="table" value="product_approvals" /><input type="hidden" name="row_id" value={a.id} />
                  <Button kind="danger" type="submit" disabled={locked}>Delete</Button>
                </form>
              </div>
              <ul className="mt-3 flex flex-col gap-1 text-sm">
                {configs.filter((c) => c.product_approval_id === a.id).map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 rounded bg-soft px-3 py-2">
                    <span><span className="font-medium">{c.label}</span> · max {Number(c.max_width_in)}×{Number(c.max_height_in)} in · +{Number(c.rated_pos_psf)} / −{Number(c.rated_neg_psf)} psf{c.mullion_covered ? " · mullion covered" : ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {!locked ? (
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <form action={addApproval} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="job_id" value={job.id} />
              <h3 className="font-semibold sm:col-span-2">Add a product approval</h3>
              <Field label="Source"><select name="source" className={inputCls}><option value="miami_dade_noa">Miami-Dade NOA</option><option value="fl_pa">Florida Product Approval</option></select></Field>
              <Field label="Number" hint="24-0312.05 or FL12345"><input name="number" required className={inputCls} /></Field>
              <Field label="Revision (FL only)"><input name="revision" placeholder="R3" className={inputCls} /></Field>
              <Field label="Expires on"><input name="expires_on" type="date" className={inputCls} /></Field>
              <Field label="Manufacturer"><input name="manufacturer" className={inputCls} /></Field>
              <Field label="Product"><input name="product_name" className={inputCls} /></Field>
              <Field label="FBC edition year"><input name="code_edition_year" type="number" placeholder="2023" className={inputCls} /></Field>
              <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" name="hvhz_approved" defaultChecked className="size-5" /> Approved for HVHZ</label>
              <div className="sm:col-span-2"><Button type="submit">Add approval</Button></div>
            </form>

            <form action={addConfig} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="job_id" value={job.id} />
              <h3 className="font-semibold sm:col-span-2">Add a row from its rating table</h3>
              <div className="sm:col-span-2">
                <Field label="Approval">
                  <select name="product_approval_id" required className={inputCls}>
                    {approvals.map((a) => <option key={a.id} value={a.id}>{a.number}</option>)}
                  </select>
                </Field>
              </div>
              <div className="sm:col-span-2"><Field label="Row label" hint="e.g. Table 1, row 4: laminated glass, Type A anchors"><input name="label" required className={inputCls} /></Field></div>
              <Field label="Max width (in)"><input name="max_width_in" required className={inputCls} /></Field>
              <Field label="Max height (in)"><input name="max_height_in" required className={inputCls} /></Field>
              <Field label="Rated +psf"><input name="rated_pos_psf" required type="number" step="0.1" min="0" className={inputCls} /></Field>
              <Field label="Rated −psf"><input name="rated_neg_psf" required type="number" step="0.1" className={inputCls} /></Field>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="mullion_covered" className="size-5" /> This approval covers mullions</label>
              <div className="sm:col-span-2"><Button type="submit" disabled={approvals.length === 0}>Add row</Button></div>
            </form>
          </div>
        ) : null}
      </Card>

      {/* ---------------------------------------------------------------- contract */}
      <Card title="Contract">
        <form action={setContractSigned} className="flex flex-wrap items-center gap-4">
          <input type="hidden" name="job_id" value={job.id} />
          <input type="hidden" name="signed" value={job.contract_signed_confirmed ? "false" : "true"} />
          <span>{job.contract_signed_confirmed ? "Signed contract confirmed." : "No signed contract confirmed yet."}</span>
          <Button kind="ghost" type="submit" disabled={locked}>{job.contract_signed_confirmed ? "Mark as not signed" : "Confirm signed contract"}</Button>
        </form>
      </Card>
    </div>
  );
}
