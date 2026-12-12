/**
 * Town of Cary rules for sheds (accessory structures) and fences at detached houses, from the Cary Land
 * Development Ordinance (LDO, current through Supp. No. 62). Code decides pass/fail; every finding cites its
 * section.
 *
 * - Sheds:
 *   - at least 5 ft from side and rear lot lines, and never in a roadway setback: 50 ft from a thoroughfare,
 *     30 ft from a collector avenue, 20 ft from other streets (Table 6.1-1, Table 6.3-1);
 *   - closer than 5 ft to the house it counts as attached and needs the house's setbacks (5.3.2(D)(1));
 *   - not in an easement (5.3.2(D)(2)); 35 ft tall at most (Table 6.1-1);
 *   - all detached accessory structures together at most 33% of the house's heated floor area; on lots of
 *     40,000 sq ft or more, also at most 5% of the lot, one structure at most 70% of the heated area, and one
 *     over 50% of it needs the house's setbacks (5.3.2(E)).
 * - Permits: a shed is a permitted use (3.6), so the only permit is the NC building permit for an accessory
 *   building over 12 ft in any dimension.
 * - Fences, 7.2.7: up to 8 ft within setbacks. Within 30 ft of a thoroughfare or collector street, a fence over
 *   42 inches needs a fence permit, evergreen shrubs every 5 ft on the street side, and has to sit 5 ft
 *   (preferably 10) inside the property line.
 *
 * Street classes come from Cary's thoroughfare and collector map (SiteContext.streetClasses). Not covered
 * (said in the output instead of guessed): PDD and other planned districts, easements and buffers, septic,
 * Neuse and Jordan Lake riparian buffers, HOA rules.
 */
import { distToSegment, rectCorners, rectToSegment, type FrameRect } from "./geometry";
import { clearOfBuildings } from "./fuquay";
import { fmtFt, type FenceSegment, type FenceSpec, type Finding, type Rules, type ShedSpec, type SiteContext, type StreetClass } from "./jurisdiction";
import type { Lot, LotSide } from "./lot";
import { insideLot } from "./raleigh";

export const CARY_SOURCE = "Town of Cary Land Development Ordinance (Supp. No. 62), read 2026-12-11";

/** House side and rear setbacks by district (Table 6.1-1; R-80 and R-40 with public sewer). */
const DISTRICTS: Record<string, { side: number; rear: number }> = {
  R80: { side: 15, rear: 30 },
  R40: { side: 15, rear: 30 },
  R20: { side: 10, rear: 25 },
  R12: { side: 10, rear: 25 },
  R8: { side: 5, rear: 20 },
};

/** "R12CU", "R12-C", "R-12" -> "R12". */
export const caryDistrict = (zoning: string | null) => (zoning ?? "").toUpperCase().replace(/[\s-]/g, "").replace(/(CU|C)$/, "");
/** Planned Development District (PDD Major or Minor): its master plan sets the dimensions (LDO 4.5.3). */
export const isCaryPdd = (zoning: string | null) => /^PDD/i.test((zoning ?? "").trim());
/** House setbacks: the district's, or R-12's standing in for a PDD's master plan (which PermitDo can't read). */
const districtOf = (zoning: string | null) => DISTRICTS[caryDistrict(zoning)] ?? DISTRICTS.R12;
const PDD_NOTE: Finding = {
  ok: true,
  level: "warn",
  message: "This lot is in a planned development (PDD). Its approved master plan can set different setbacks and rules, and where it's silent Cary's town-wide rules apply. PermitDo checked the town-wide rules; check the PDD's master plan or ask Cary Planning",
  cite: "Cary LDO 4.5.3(C)(3)",
};

const ACCESSORY = 5;
const ATTACHED_WITHIN = 5;
const MAX_HEIGHT = 35;
const BIG_LOT = 40_000;

/** Roadway setback for a street (Table 6.1-1). */
const ROADWAY: Record<StreetClass | "local", number> = { thoroughfare: 50, collector_avenue: 30, collector_street: 20, local: 20 };
const CLASS_LABEL: Record<StreetClass | "local", string> = { thoroughfare: "a thoroughfare", collector_avenue: "a collector avenue", collector_street: "a collector street", local: "a local street" };

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
export const streetKey =(name: string | null) => (name ?? "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();
export function classOf(side: LotSide, ctx: SiteContext): StreetClass | "local" {
  const k = streetKey(side.street);
  return (k && ctx.streetClasses?.[k]) || "local";
}

export function caryShed(lot: Lot, rect: FrameRect, s: ShedSpec, ctx: SiteContext): Finding[] {
  const d = districtOf(ctx.zoning);
  const out: Finding[] = [];
  const inside = rectCorners(rect).every((c) => insideLot(lot, c));
  out.push({ ok: inside, level: inside ? "pass" : "fail", message: inside ? "Inside the lot lines" : "Part of the shed is outside the lot lines", cite: "Lot lines from Wake County GIS" });
  const overlap = clearOfBuildings(lot, rect);
  if (overlap) out.push(overlap);

  const area = s.width * s.depth;
  const big = lot.areaSqft >= BIG_LOT;
  // Closer than 5 ft to the house it's attached; on a big lot, one over half the heated area needs the house's setbacks too.
  const toHouse = lot.house ? Math.min(...lot.house.ring.map((p, i, r) => rectToSegment(rect, p, r[(i + 1) % r.length]))) : Infinity;
  const attached = toHouse < ATTACHED_WITHIN;
  const overHalf = big && !!ctx.heatedArea && area > ctx.heatedArea / 2;
  const principal = attached || overHalf;
  const houseSetbacks = isCaryPdd(ctx.zoning) ? `the master plan's; R-12's ${d.side} ft side and ${d.rear} ft rear used here` : `${d.side} ft side, ${d.rear} ft rear`;
  if (attached && toHouse > 0) out.push({ ok: true, level: "warn", message: `${fmtFt(toHouse)} ft from the house, so Cary treats it as attached: it needs the house's setbacks (${houseSetbacks})`, cite: "Cary LDO 5.3.2(D)(1)" });
  if (overHalf) out.push({ ok: true, level: "warn", message: `Over half the house's heated area on a lot of 40,000 sq ft or more, so it needs the house's setbacks (${houseSetbacks})`, cite: "Cary LDO 5.3.2(E)(1)(c)" });

  for (const kind of ["side", "rear"] as const) {
    const ds = lot.sides.filter((x) => x.kind === kind).map((x) => rectToSegment(rect, x.a, x.b));
    if (!ds.length) continue;
    const dist = Math.min(...ds);
    const need = principal ? (kind === "side" ? d.side : d.rear) : ACCESSORY;
    const ok = dist + 0.05 >= need;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(dist)} ft from the ${kind} lot line; needs at least ${need} ft`, cite: principal ? "Cary LDO Table 6.1-1 (house setback)" : "Cary LDO Table 6.3-1" });
  }
  for (const side of lot.sides.filter((x) => x.kind === "front" || x.kind === "street")) {
    const cls = classOf(side, ctx);
    const need = ROADWAY[cls];
    const dist = rectToSegment(rect, side.a, side.b);
    const ok = dist + 0.05 >= need;
    const label = side.kind === "front" ? "front lot line" : "side street";
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(dist)} ft from the ${label}; needs at least ${need} ft (the roadway setback from ${CLASS_LABEL[cls]}${side.street ? `, ${titleCase(side.street)}` : ""})`, cite: "Cary LDO Table 6.1-1, Table 6.3-1" });
  }

  const okH = s.height <= MAX_HEIGHT;
  out.push({ ok: okH, level: okH ? "pass" : "fail", message: `${fmtFt(s.height)} ft tall; the limit is ${MAX_HEIGHT} ft`, cite: "Cary LDO Table 6.1-1" });

  const existing = lot.house ? lot.others.reduce((sum, b) => sum + b.area, 0) : 0;
  const total = area + existing;
  const sumText = existing ? `${fmtFt(area)} sq ft plus about ${Math.round(existing)} sq ft of outbuildings already on the lot is ${Math.round(total)} sq ft` : `${fmtFt(area)} sq ft`;
  if (ctx.heatedArea) {
    const cap = ctx.heatedArea * 0.33;
    const ok = total <= cap;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${sumText}; all detached accessory structures together can be at most 33% of the house's ${Math.round(ctx.heatedArea).toLocaleString("en-US")} heated sq ft (${Math.round(cap).toLocaleString("en-US")})`, cite: "Cary LDO 5.3.2(E)(1)" });
    if (big) {
      const one = area <= ctx.heatedArea * 0.7;
      out.push({ ok: one, level: one ? "pass" : "fail", message: `On a lot of 40,000 sq ft or more, one accessory structure can be at most 70% of the house's heated area (${Math.round(ctx.heatedArea * 0.7).toLocaleString("en-US")} sq ft)`, cite: "Cary LDO 5.3.2(E)(1)(b)" });
    }
  } else {
    out.push({ ok: true, level: "warn", message: "County records don't list the house's heated area. All detached accessory structures together can be at most 33% of it; confirm", cite: "Cary LDO 5.3.2(E)(1)" });
  }
  if (big) {
    const cap = lot.areaSqft * 0.05;
    const ok = total <= cap;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${sumText}; on a lot of 40,000 sq ft or more, all of them together can be at most 5% of the lot (${Math.round(cap).toLocaleString("en-US")} sq ft)`, cite: "Cary LDO 5.3.2(E)(1)(a)" });
  }
  if (!lot.house) out.push({ ok: true, level: "warn", message: "The building map doesn't show this house, so outbuildings already on the lot aren't counted and the distance to the house wasn't checked (closer than 5 ft counts as attached); confirm on site", cite: "Cary LDO 5.3.2(D)(1), (E)" });

  out.push({ ok: true, level: "warn", message: "Keep the shed out of any easement and any buffer shown on the plat. Check the survey", cite: "Cary LDO 5.3.2(D)(2)" });
  if (isCaryPdd(ctx.zoning)) out.push(PDD_NOTE);
  else if (/(CU|-C)$/i.test(ctx.zoning ?? "")) out.push({ ok: true, level: "warn", message: `This lot is in a conditional district (${ctx.zoning}); its approved conditions can add rules. Check with Cary Planning`, cite: "Cary LDO 3.4 (conditional zoning)" });
  return out;
}

export function caryShedPermit(s: ShedSpec): { kind: "building" | "none"; message: string } {
  return Math.max(s.width, s.depth, s.height) > 12
    ? { kind: "building", message: "Over 12 ft in a dimension, so it needs a building permit from Cary Inspections" }
    : { kind: "none", message: "12 ft or less in every direction, so Cary doesn't need a permit for it; it still has to meet the rules" };
}

/** Lot lines on a thoroughfare or collector street, where fences over 42 inches need a permit. */
function busyStreetSides(lot: Lot, ctx: SiteContext): LotSide[] {
  return lot.sides.filter((x) => (x.kind === "front" || x.kind === "street") && classOf(x, ctx) !== "local");
}
const segNear = (g: FenceSegment, side: LotSide, within: number) =>
  Math.min(distToSegment(g.a, side.a, side.b), distToSegment(g.b, side.a, side.b), distToSegment({ x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 }, side.a, side.b)) < within;

/** True when part of this fence (or, with no segments yet, any fence on this lot) needs Cary's fence permit. */
export function caryFencePermitNeeded(lot: Lot, segs: FenceSegment[] | null, ctx: SiteContext, height?: number): boolean {
  const busy = busyStreetSides(lot, ctx);
  if (!busy.length || (height !== undefined && height <= 3.5)) return false;
  return segs === null || segs.some((g) => busy.some((b) => segNear(g, b, 30)));
}

export function caryFence(lot: Lot, segs: FenceSegment[], f: FenceSpec, ctx: SiteContext): { findings: Finding[]; streetSegments: number[] } {
  const out: Finding[] = [];
  const ok = f.height <= 8;
  out.push({ ok, level: ok ? "pass" : "fail", message: ok ? `${fmtFt(f.height)} ft; fences can be up to 8 ft within the setbacks` : `${fmtFt(f.height)} ft is over the 8 ft limit for fences within the setbacks (along the lot lines)`, cite: "Cary LDO 7.2.7(B)" });
  const busy = busyStreetSides(lot, ctx);
  const streetSegments: number[] = [];
  segs.forEach((g, i) => {
    if (busy.some((b) => segNear(g, b, 30))) streetSegments.push(i);
  });
  if (streetSegments.length && f.height > 3.5) {
    const names = [...new Set(busy.map((b) => titleCase(b.street ?? "")).filter(Boolean))].join(" and ");
    out.push({ ok: true, level: "warn", message: `Part of the fence is within 30 ft of ${names}, a thoroughfare or collector street: it needs a Cary fence permit, an evergreen shrub every 5 ft on the street side, and has to sit at least 5 ft (preferably 10) inside the property line, framing facing in`, cite: "Cary LDO 7.2.7(C), (E), (G)" });
  }
  out.push({ ok: true, level: "warn", message: "Keep the fence out of sight triangles at driveways and street corners, and don't disturb buffer plantings", cite: "Cary LDO 7.2.7(B), (F)" });
  if (isCaryPdd(ctx.zoning)) out.push(PDD_NOTE);
  return { findings: out, streetSegments };
}

export const CARY: Rules = {
  code: "CA",
  name: "Cary",
  ordinance: "the Town of Cary Land Development Ordinance",
  source: CARY_SOURCE,
  unsupportedZoning(z) {
    if (!z) return null;
    return DISTRICTS[caryDistrict(z)] || isCaryPdd(z) ? null : "PermitDo covers houses in Cary's residential districts (R-80, R-40, R-20, R-12, R-8) and planned developments (PDD) so far.";
  },
  checkShed: caryShed,
  shedPermit: caryShedPermit,
  checkFence: caryFence,
  fencePermit: "Cary needs a fence permit only for a fence over 42 inches within 30 ft of a thoroughfare or collector street",
  noFencePermit: true,
  fencePermitNeeded: (lot, segs, ctx, height) => caryFencePermitNeeded(lot, segs, ctx, height),
  filing: {
    shed: [
      "Cary needs a building permit only for a shed over 12 ft in any dimension. If this one needs it, apply with Cary Inspections and Permits (carync.gov, Permits) and attach this site plan and the property survey.",
      "If it doesn't, keep this plan with the job to show the shed meets the ordinance.",
    ],
    fence: [
      "Cary needs a fence permit only for a fence over 42 inches within 30 ft of a thoroughfare or collector street. If this one needs it, apply with Cary Inspections and Permits (carync.gov, Permits) with this site plan.",
      "Otherwise there's nothing to file; keep this plan with the job. If the subdivision has an HOA, get its approval before building.",
    ],
  },
  byHand: {
    shed: ["Any easements or buffers along the lot lines, from the survey or plat"],
    fence: ["Any easements or buffers along the lot lines, from the survey or plat"],
  },
  dataNote: "Lot lines are from Wake County GIS, buildings from FEMA's USA Structures map and street classes from Cary's thoroughfare map, not a survey. Check this plan against the property survey and attach both.",
  form: null,
  facts(type, _lot, s, ctx) {
    const d = DISTRICTS[caryDistrict(ctx.zoning)];
    const out = [`Rules are from the ${CARY_SOURCE}. PermitDo covers detached houses in Cary's R-80, R-40, R-20, R-12 and R-8 districts (and their conditional versions) and in planned developments (PDD).`];
    if (isCaryPdd(ctx.zoning)) out.push("This lot is in a planned development (PDD). Its approved master plan sets the dimensions and can change other rules; where the plan is silent, Cary's town-wide rules apply (LDO 4.5.3). PermitDo checks the town-wide rules and says to confirm against the master plan.");
    if (type !== "fence") {
      out.push(
        "Sheds in Cary: at least 5 ft from side and rear lot lines (LDO Table 6.3-1), and never in a roadway setback: 50 ft from a thoroughfare, 30 ft from a collector avenue, 20 ft from other streets (Table 6.1-1). Closer than 5 ft to the house it counts as attached and needs the house's setbacks. Not in an easement. 35 ft tall at most.",
        "Size: all detached accessory structures together at most 33% of the house's heated floor area. On lots of 40,000 sq ft or more, also at most 5% of the lot, one structure at most 70% of the heated area, and one over 50% of it needs the house's setbacks (LDO 5.3.2(E)).",
        "Permits: a shed is a permitted use in Cary, so the only permit is a building permit when it's over 12 ft in any dimension.",
      );
      if (d) out.push(`This lot is ${ctx.zoning}: the house setbacks are ${d.side} ft side and ${d.rear} ft rear.`);
      if (s) out.push(`This shed (${s.width} by ${s.depth} ft, ${s.height} ft tall): ${caryShedPermit(s).message}.`);
    }
    if (type !== "shed") {
      out.push("Fences in Cary (LDO 7.2.7): up to 8 ft within the setbacks, front yard included. Within 30 ft of a thoroughfare or collector street, a fence over 42 inches needs a fence permit, evergreen shrubs every 5 ft on the street side, and has to sit at least 5 ft inside the property line. No permit otherwise.");
    }
    const busy = Object.entries(ctx.streetClasses ?? {});
    if (busy.length) out.push(`Streets by this lot on Cary's thoroughfare map: ${busy.map(([k, v]) => `${k} (${CLASS_LABEL[v].replace(/^a /, "")})`).join(", ")}.`);
    return out;
  },
};
