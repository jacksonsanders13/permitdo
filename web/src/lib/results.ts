import type { Outcome } from "@/domain/rules/types";
import { approvalKey, type LoadedJob } from "./job";
import { describeFinding } from "./messages";

const severity: Record<Outcome, number> = { pass: 0, warn: 1, engineer: 2, fail: 3 };
export const worstOutcome = (os: Outcome[]) => os.reduce<Outcome>((w, o) => (severity[o] > severity[w] ? o : w), "pass");

/** True when the latest check run was made on the job as it is now. */
export const checksCurrent = (d: LoadedJob) => !!d.latestRun && d.latestRun.job_version === d.job.version;

/**
 * Each opening's result from the latest run: its own findings plus its approval's (an expired NOA
 * fails every opening that uses it). Same logic as the job page.
 */
export function openingResults(d: LoadedJob): Record<string, Outcome | null> {
  const current = checksCurrent(d);
  const approvalById = new Map(d.approvals.map((a) => [a.id, a]));
  const subjectOf = (p: Record<string, unknown>) => p.subject as { approvalKey?: string } | undefined;
  const out: Record<string, Outcome | null> = {};
  for (const o of d.openings) {
    const c = d.configs.find((x) => x.id === o.approval_config_id);
    const a = c ? approvalById.get(c.product_approval_id) : undefined;
    const all = d.findings.filter((f) => f.opening_id === o.id || (a && subjectOf(f.params)?.approvalKey === approvalKey(a)));
    out[o.id] = current && all.length ? worstOutcome(all.map((f) => f.outcome)) : null;
  }
  return out;
}

/** The Review notes (warn findings) in words, for the package. */
export const reviewNotes = (d: LoadedJob) => [...new Set(d.findings.filter((f) => f.outcome === "warn").map((f) => describeFinding(f.message_code, f.params)))];
