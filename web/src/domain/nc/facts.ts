/**
 * What PermitDo knows, as plain sentences, for answering a contractor's side question ("can it go
 * closer to the fence?"). Every number comes from the same rule code that decides pass/fail, so an
 * answer built only from these facts can't drift from what the checks do. Pure.
 */
import type { Answers, PermitType } from "./conversation";
import type { Lot } from "./lot";
import { RALEIGH_SOURCE, shedPermit, shedSetbacks, shedTable, STREET_SETBACK_FT, type Finding } from "./raleigh";

export interface FactInput {
  type?: PermitType;
  lot?: Lot | null;
  zoning?: string | null;
  heatedArea?: number | null;
  answers?: Answers;
  /** The checks on the plan shown last, if any. */
  findings?: Finding[];
}

const n = (x: number) => Math.round(x).toLocaleString("en-US");

export function knownFacts(f: FactInput): string[] {
  const out: string[] = [
    `PermitDo handles fence and shed (accessory building) permits at detached houses in the City of Raleigh's residential districts (R-1 to R-10). Rules are from the ${RALEIGH_SOURCE}.`,
    "PermitDo makes the site plan and fills in the city's application; the contractor downloads them and submits to the city. PermitDo doesn't file anything.",
    "Not checked yet, so the contractor has to confirm them: alleys, thoroughfare fence rules (Sec. 7.2.8.3), sight triangles at corners, historic overlay review, easements, septic areas, HOA rules.",
  ];
  const a = f.answers ?? {};
  const lot = f.lot ?? null;
  if (lot) {
    out.push(`This lot: about ${n(lot.areaSqft)} sq ft${lot.corner ? ", a corner lot" : ""}${f.zoning ? `, zoned ${f.zoning}` : ""}. ${lot.house ? "The house is on the city's building map." : "The house isn't on the city's building map."} ${lot.others.length ? `About ${n(lot.others.reduce((s, b) => s + b.area, 0))} sq ft of other outbuildings are already on the lot.` : "No other outbuildings show on the map."}`);
  }

  if (f.type !== "fence") {
    const t = shedTable(lot?.areaSqft ?? 10_000);
    const spec = a.width && a.depth && a.height ? { width: a.width, depth: a.depth, height: a.height } : null;
    out.push(
      `Sheds (Raleigh UDO Sec. 6.7.2): no closer than 6 ft to the house or any other building; at or behind the front wall of the house; at most 26 ft tall (Table G).`,
      `Shed setbacks by lot size (Table F): lots under 4,000 sq ft and 4,000 to 9,999 sq ft: 5 ft from side and rear lot lines, 10 ft from a side street. 10,000 to 40,000 sq ft: 5 ft side and rear, 15 ft side street. Over 40,000 sq ft: 10 ft side and rear, 15 ft side street. A shed of 150 sq ft or less and 10 ft or less tall only needs 5 ft from side and rear lines on any lot.`,
      `All accessory buildings on a lot together can total up to ${lot ? `${n(t.floorCap)} sq ft on this lot (${t.column})` : "600 to 1,200 sq ft depending on lot size"}, or half the house's heated area if that's more (Table E)${f.heatedArea ? `; this house has ${n(f.heatedArea)} sq ft heated, so the cap here is ${n(Math.max(t.floorCap, f.heatedArea * 0.5))} sq ft` : ""}.`,
      "Permit kind: a shed 12 ft or less in every direction needs a zoning permit; over 12 ft in any direction needs a building permit with construction drawings.",
    );
    if (lot && spec) {
      const sb = shedSetbacks(lot, spec);
      out.push(`This shed (${spec.width} by ${spec.depth} ft, ${spec.height} ft tall) on this lot needs ${sb.side} ft from side lot lines, ${sb.rear} ft from the rear line${lot.corner ? `, ${sb.sideStreet} ft from the side street` : ""}. ${shedPermit(spec).message}.`);
    }
  }
  if (f.type !== "shed") {
    out.push(
      `Fences (Raleigh UDO Sec. 7.2.8): up to 8 ft tall in side and rear setbacks (7.2.8.9). In a front or side street setback (PermitDo treats within ${STREET_SETBACK_FT} ft of a street line as in it): up to 6.5 ft, and above 4 ft it has to be at least 50% open, so no solid privacy fence over 4 ft there (7.2.8.8). No chain link in a front or side street setback (7.2.8.6).`,
      "Fences stay out of drainage and utility easements unless the city approves in writing; the survey shows the exact lot line. Raleigh needs a zoning permit for a new fence.",
    );
  }
  if (f.findings?.length) {
    out.push(`Checks on the current plan: ${f.findings.map((x) => `${x.level === "fail" ? "FAILS" : x.level === "warn" ? "note" : "passes"}: ${x.message} (${x.cite})`).join("; ")}.`);
  }
  return out;
}
