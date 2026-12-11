/**
 * What PermitDo knows, as plain sentences, for answering a contractor's side question ("can it go
 * closer to the fence?"). Every number comes from the same rule code that decides pass/fail, so an
 * answer built only from these facts can't drift from what the checks do. Pure.
 */
import type { Answers, PermitType } from "./conversation";
import type { Finding, Rules } from "./jurisdiction";
import type { Lot } from "./lot";
import { RALEIGH } from "./raleigh";

export interface FactInput {
  type?: PermitType;
  /** The town whose rules apply; Raleigh before the lot is known. */
  rules?: Rules | null;
  lot?: Lot | null;
  zoning?: string | null;
  heatedArea?: number | null;
  inTownLimits?: boolean | null;
  answers?: Answers;
  /** The checks on the plan shown last, if any. */
  findings?: Finding[];
  /** "Raleigh and Garner" */
  covered?: string;
}

const n = (x: number) => Math.round(x).toLocaleString("en-US");

export function knownFacts(f: FactInput): string[] {
  const rules = f.rules ?? RALEIGH;
  const a = f.answers ?? {};
  const lot = f.lot ?? null;
  const out: string[] = [
    `PermitDo handles fence and shed (accessory building) permits at detached houses in ${f.covered ?? "Raleigh"}, NC, using each town's own rules. This job is under ${rules.name}'s rules (${rules.ordinance}).`,
    "PermitDo makes the site plan and the rules check, and fills in the town's application where it has one; the contractor downloads them and submits to the town. PermitDo doesn't file anything.",
    "Not checked yet, so the contractor has to confirm them: alleys, thoroughfare rules, sight triangles at corners and driveways, historic and other overlay reviews, easements, septic areas, HOA rules.",
  ];
  if (lot) {
    out.push(`This lot: about ${n(lot.areaSqft)} sq ft${lot.corner ? ", a corner lot" : ""}${f.zoning ? `, zoned ${f.zoning}` : ""}. ${lot.house ? "The house is on the building map." : "The house isn't on the building map."} ${lot.others.length ? `About ${n(lot.others.reduce((s, b) => s + b.area, 0))} sq ft of other outbuildings are already on the lot.` : "No other outbuildings show on the map."}`);
  }
  const spec = a.width && a.depth && a.height ? { width: a.width, depth: a.depth, height: a.height } : null;
  out.push(...rules.facts(f.type, lot, spec, { zoning: f.zoning ?? null, heatedArea: f.heatedArea ?? null, inTownLimits: f.inTownLimits ?? null }));
  if (f.findings?.length) {
    out.push(`Checks on the current plan: ${f.findings.map((x) => `${x.level === "fail" ? "FAILS" : x.level === "warn" ? "note" : "passes"}: ${x.message} (${x.cite})`).join("; ")}.`);
  }
  return out;
}
