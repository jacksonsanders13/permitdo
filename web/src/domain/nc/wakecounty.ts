/**
 * Wake County rules for sheds (accessory buildings) and fences at detached houses in the unincorporated
 * county (planning jurisdiction WC), from the Wake County Unified Development Ordinance (the copy read was
 * amended through 2025-10-20). Code decides pass/fail; every finding cites its section.
 *
 * - Sheds, UDO 4-70-1:
 *   - (B) at most 3 accessory buildings on a lot in a residential district;
 *   - (C) all of them together no more floor area than the house;
 *   - (D) at least 5 ft from side and rear lot lines;
 *   - (E) no taller than the house or 24 ft, whichever is greater; within 10 ft of a lot line of residential
 *     property, at most 15 ft and one story;
 *   - (F) no nearer the street than the house, or 50 ft, whichever is less.
 * - Permits, UDO 19-42-1: a Land Use Permit for any new structure (with a plot plan drawn to scale); the NC
 *   building code needs a building permit too when a shed is over 12 ft in any dimension. Fences that enclose
 *   a lot are exempt (19-42-1(C)(4)).
 * - Fences: the UDO sets no height limit for residential fences; they stay out of sight triangles (17-10-2).
 *
 * Not covered (said in the output instead of guessed): septic fields and repair areas, easements, impervious
 * surface limits, watershed rules, the house's height, conditional-use conditions, HOA rules.
 */
import { distToSegment, rectCorners, rectToSegment, type FrameRect } from "./geometry";
import { clearOfBuildings } from "./fuquay";
import { fmtFt, type FenceSegment, type FenceSpec, type Finding, type Rules, type ShedSpec, type SiteContext } from "./jurisdiction";
import type { Lot, LotSide } from "./lot";
import { insideLot } from "./raleigh";

export const WAKE_SOURCE = "Wake County Unified Development Ordinance (amended through 2025-10-20), read 2026-12-11";

/** Conventional-development house setbacks (UDO 5-11-1 and 5-11-2). Open space subdivisions (5-12) are smaller. */
const DISTRICTS: Record<string, { front: number; side: number; rear: number }> = {
  "R-80W": { front: 40, side: 20, rear: 30 },
  "R-40W": { front: 30, side: 15, rear: 30 },
  "R-80": { front: 40, side: 20, rear: 30 },
  "R-40": { front: 30, side: 15, rear: 30 },
  "R-30": { front: 30, side: 10, rear: 30 },
  "R-20": { front: 30, side: 10, rear: 30 },
  "R-15": { front: 20, side: 10, rear: 30 },
  "R-10": { front: 20, side: 10, rear: 30 },
  "R-5": { front: 20, side: 10, rear: 30 },
};

/** "CU-R-30" or "CZ-R-30" (conditional districts) -> "R-30". */
export const wakeDistrict = (zoning: string | null) => (zoning ?? "").toUpperCase().replace(/\s+/g, "").replace(/^(CU|CZ)-/, "");

const SIDE_REAR = 5;
const MAX_COUNT = 3;
const STREET_CAP = 50;
const MIN_STREET_SETBACK = 10;
const NEAR_LINE = 10;
const NEAR_LINE_HEIGHT = 15;
const HEIGHT = 24;

const distToSide = (rect: FrameRect, s: LotSide) => rectToSegment(rect, s.a, s.b);

export function wakeShed(lot: Lot, rect: FrameRect, s: ShedSpec, ctx: SiteContext): Finding[] {
  const out: Finding[] = [];
  const inside = rectCorners(rect).every((c) => insideLot(lot, c));
  out.push({ ok: inside, level: inside ? "pass" : "fail", message: inside ? "Inside the lot lines" : "Part of the shed is outside the lot lines", cite: "Lot lines from Wake County GIS" });
  const overlap = clearOfBuildings(lot, rect);
  if (overlap) out.push(overlap);

  // (D) 5 ft from side and rear lines; (E) within 10 ft of one, 15 ft and one story at most.
  for (const kind of ["side", "rear"] as const) {
    const ds = lot.sides.filter((x) => x.kind === kind).map((x) => distToSide(rect, x));
    if (!ds.length) continue;
    const d = Math.min(...ds);
    const ok = d + 0.05 >= SIDE_REAR;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(d)} ft from the ${kind} lot line; needs at least ${SIDE_REAR} ft`, cite: "Wake County UDO 4-70-1(D)" });
    if (d < NEAR_LINE - 0.05 && s.height > NEAR_LINE_HEIGHT) {
      out.push({ ok: false, level: "fail", message: `${fmtFt(s.height)} ft tall and ${fmtFt(d)} ft from the ${kind} lot line; within ${NEAR_LINE} ft of a neighboring residential lot it can be at most ${NEAR_LINE_HEIGHT} ft and one story`, cite: "Wake County UDO 4-70-1(E)" });
    }
  }

  // (F) No nearer the street than the house, or 50 ft, whichever is less. Checked against every street line.
  const h = lot.house;
  for (const side of lot.sides.filter((x) => x.kind === "front" || x.kind === "street")) {
    const d = distToSide(rect, side);
    const houseD = h ? Math.min(...h.ring.map((p) => distToSegment(p, side.a, side.b))) : null;
    const need = houseD === null ? STREET_CAP : Math.min(houseD, STREET_CAP);
    const label = side.kind === "front" ? "front lot line" : "side street";
    // With no house on the map, the house still has to meet a street setback of at least 10 ft (the smallest in
    // 5-11 and 5-12), so a shed nearer than that is certainly nearer than the house.
    const ok = d + 0.05 >= (houseD === null ? MIN_STREET_SETBACK : need);
    if (houseD === null && !ok) out.push({ ok, level: "fail", message: `${fmtFt(d)} ft from the ${label}; a house here has to be at least ${MIN_STREET_SETBACK} ft from the street, and the shed can't be nearer the street than the house`, cite: "Wake County UDO 4-70-1(F), 5-11, 5-12" });
    else if (d + 0.05 >= need) out.push({ ok, level: "pass", message: `${fmtFt(d)} ft from the ${label}; needs at least ${fmtFt(need)} ft (no nearer the street than the house, or 50 ft)`, cite: "Wake County UDO 4-70-1(F)" });
    else if (houseD === null) out.push({ ok: true, level: "warn", message: `${fmtFt(d)} ft from the ${label}. The building map doesn't show this house: the shed can't be nearer the street than the house (or 50 ft, whichever is less); check on site`, cite: "Wake County UDO 4-70-1(F)" });
    else out.push({ ok: false, level: "fail", message: `${fmtFt(d)} ft from the ${label}; needs at least ${fmtFt(need)} ft, since it can't be nearer the street than the house (or 50 ft, whichever is less)`, cite: "Wake County UDO 4-70-1(F)" });
  }

  out.push(
    s.height <= HEIGHT
      ? { ok: true, level: "pass", message: `${fmtFt(s.height)} ft tall; up to ${HEIGHT} ft is allowed (taller only if the house is taller)`, cite: "Wake County UDO 4-70-1(E)" }
      : { ok: true, level: "warn", message: `${fmtFt(s.height)} ft tall, over ${HEIGHT} ft: allowed only if the house is at least that tall; confirm`, cite: "Wake County UDO 4-70-1(E)" },
  );

  if (h) {
    const count = lot.others.length + 1;
    const ok = count <= MAX_COUNT;
    out.push({ ok, level: ok ? "pass" : "fail", message: lot.others.length ? `${lot.others.length} other outbuilding${lot.others.length > 1 ? "s" : ""} already on the map, so this would be ${count}; the limit is ${MAX_COUNT} per lot` : `The only outbuilding on the lot; the limit is ${MAX_COUNT} per lot`, cite: "Wake County UDO 4-70-1(B)" });
  } else {
    out.push({ ok: true, level: "warn", message: `The building map doesn't show this house, so existing sheds aren't counted. Wake County allows ${MAX_COUNT} accessory buildings per lot; confirm on site`, cite: "Wake County UDO 4-70-1(B)" });
  }

  if (ctx.heatedArea) {
    const existing = h ? lot.others.reduce((sum, b) => sum + b.area, 0) : 0;
    const total = s.width * s.depth + existing;
    const ok = total <= ctx.heatedArea;
    out.push({
      ok,
      level: ok ? "pass" : "fail",
      message: `${existing ? `${fmtFt(s.width * s.depth)} sq ft plus about ${Math.round(existing)} sq ft of outbuildings already on the lot is ${Math.round(total)} sq ft` : `${fmtFt(s.width * s.depth)} sq ft`}; all accessory buildings together can't have more floor area than the house (${Math.round(ctx.heatedArea).toLocaleString("en-US")} heated sq ft in county records)`,
      cite: "Wake County UDO 4-70-1(C)",
    });
  } else {
    out.push({ ok: true, level: "warn", message: "County records don't list the house's heated area. All accessory buildings together can't have more floor area than the house; confirm", cite: "Wake County UDO 4-70-1(C)" });
  }

  out.push({ ok: true, level: "warn", message: "If the lot is on septic, call Wake County Environmental Health before applying: the shed can't sit on the drain field or its repair area", cite: "Wake County Environmental Health" });
  out.push({ ok: true, level: "warn", message: "Keep the shed out of any easement, and check the lot's impervious surface limit (30% in most residential districts)", cite: "Wake County UDO 5-11" });
  if (/^(CU|CZ)-/i.test(ctx.zoning ?? "")) out.push({ ok: true, level: "warn", message: `This lot is in a conditional district (${ctx.zoning}); its approved conditions can add rules. Check with Wake County Planning`, cite: "Wake County UDO Article 19" });
  return out;
}

export function wakeShedPermit(s: ShedSpec): { kind: "zoning" | "building"; message: string } {
  return Math.max(s.width, s.depth, s.height) > 12
    ? { kind: "building", message: "Over 12 ft in a dimension, so it needs a Wake County building permit as well as the Land Use Permit" }
    : { kind: "zoning", message: "12 ft or less in every direction, so no building permit, but Wake County needs a Land Use Permit for any new structure" };
}

export function wakeFence(lot: Lot, _segs: FenceSegment[], f: FenceSpec): { findings: Finding[]; streetSegments: number[] } {
  const out: Finding[] = [
    { ok: true, level: "pass", message: `Wake County sets no height limit for residential fences (${fmtFt(f.height)} ft)`, cite: "Wake County UDO 4-70-1 (fences excluded)" },
    { ok: true, level: "warn", message: "Keep the fence out of the sight triangles at driveways and street corners (nothing between 2 and 8 ft high there)", cite: "Wake County UDO 17-10-2" },
    { ok: true, level: "warn", message: "Check the survey for easements, and stay off the septic drain field if the lot has one", cite: "Wake County Environmental Health" },
  ];
  if (lot.corner) out.push({ ok: true, level: "warn", message: "Corner lot: nothing can block the view between 3 and 10 ft high in the triangle 10 ft and 70 ft back from the corner", cite: "Wake County UDO 8-32-11(D)" });
  return { findings: out, streetSegments: [] };
}

export const WAKE_COUNTY: Rules = {
  code: "WC",
  name: "Wake County",
  ordinance: "the Wake County Unified Development Ordinance",
  source: WAKE_SOURCE,
  unsupportedZoning(z) {
    if (!z) return null;
    return DISTRICTS[wakeDistrict(z)] ? null : "PermitDo covers houses in unincorporated Wake County's residential districts (R-80W, R-40W, R-80, R-40, R-30, R-20, R-15, R-10, R-5) so far.";
  },
  checkShed: wakeShed,
  shedPermit: wakeShedPermit,
  checkFence: (lot, segs, f) => wakeFence(lot, segs, f),
  fencePermit: "Wake County doesn't need a permit for a fence that encloses a lot (UDO 19-42-1)",
  noFencePermit: true,
  filing: {
    shed: [
      "If the lot is on septic, contact Wake County Environmental Health first (919-856-7434).",
      "Apply in the Wake County Permit Portal (wake.gov, Permits and Inspections) for a Land Use Permit, plus a building permit if the shed is over 12 ft in any dimension. Attach this site plan as the plot plan, and the property survey.",
    ],
    fence: [
      "Wake County doesn't need a permit for a fence that encloses a lot. Keep this plan with the job to show where the fence goes.",
      "If the subdivision has an HOA, get its approval before building.",
    ],
  },
  byHand: {
    shed: ["The property owner's email and phone, if you have them", "Your signature on Wake County's application", "Whether the lot is on septic, and any easements, from the survey"],
    fence: ["Any easements and the septic drain field, from the survey"],
  },
  dataNote: "Lot lines are from Wake County GIS and buildings from FEMA's USA Structures map, not a survey. Check this plan against the property survey and attach both.",
  form: null,
  facts(type, _lot, s, ctx) {
    const d = DISTRICTS[wakeDistrict(ctx.zoning)];
    const out = [`Rules are from the ${WAKE_SOURCE}. PermitDo covers detached houses in unincorporated Wake County's residential districts (R-80W, R-40W, R-80, R-40, R-30, R-20, R-15, R-10, R-5 and their conditional versions).`];
    if (type !== "fence") {
      out.push(
        `Sheds in unincorporated Wake County (UDO 4-70-1): at least ${SIDE_REAR} ft from side and rear lot lines; no nearer the street than the house, or 50 ft, whichever is less; at most ${HEIGHT} ft tall (or the house's height if that's more), and at most 15 ft and one story within 10 ft of a neighboring residential lot; at most ${MAX_COUNT} accessory buildings per lot; all of them together no more floor area than the house.`,
        "Permits: Wake County needs a Land Use Permit for any new structure, with a plot plan drawn to scale (UDO 19-42-1). A building permit is needed as well when the shed is over 12 ft in any dimension. On septic, Environmental Health has to sign off first.",
      );
      if (d) out.push(`This lot is ${ctx.zoning}: the house setbacks are ${d.front} ft front and corner, ${d.side} ft side, ${d.rear} ft rear (smaller in open space subdivisions); a shed only needs ${SIDE_REAR} ft from side and rear lines.`);
      if (s) out.push(`This shed (${s.width} by ${s.depth} ft, ${s.height} ft tall): ${wakeShedPermit(s).message}.`);
    }
    if (type !== "shed") {
      out.push("Fences in unincorporated Wake County: no height limit and no permit for a fence enclosing a lot (UDO 19-42-1). Fences can't block the sight triangles at driveways and street corners (17-10-2).");
    }
    return out;
  },
};
