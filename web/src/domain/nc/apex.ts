/**
 * Town of Apex rules for sheds (detached accessory structures) and fences at detached houses, from the Apex
 * Unified Development Ordinance (Articles 4, 5 and 8 as amended through 2026-08-25). Code decides pass/fail;
 * every finding cites its section.
 *
 * - Sheds, UDO 5.2.7:
 *   - at least 5 ft from side and rear lot lines (5.2.7.D); at least 10 ft from the house (5.2.7.B.1);
 *   - in front of the house only if at least 60 ft from the front lot line (5.2.7.B.2);
 *   - on a corner lot, at least 10 ft from the side lot line on the street (5.2.7.C);
 *   - no more than 35% of the required yard it sits in (5.2.7.B.1) — checked for the rear yard;
 *   - no taller than the house plus 5 ft (5.2.7, Height);
 *   - an accessory use no more than 25% of the building's square footage (4.5.2.A);
 *   - over 12 by 12 ft, similar materials and colors to the house (4.5.3.B).
 * - Permits: Apex Inspections needs a building permit (with a plot plan) for a storage building over 12 ft in any
 *   dimension; smaller ones need none. Fences need no permit.
 * - Fences, UDO 8.2.7: 7 ft at most; 48 inches at most in the front yard; chain-link only in side and rear yards.
 *
 * Not covered (said in the output instead of guessed): PUD, TND, SD and other planned districts, easements and
 * buffers, the house's height, thoroughfare fence treatments, HOA rules.
 */
import { rectCorners, rectToSegment, type FrameRect, type Pt } from "./geometry";
import { clearOfBuildings } from "./fuquay";
import { fmtFt, type FenceSegment, type FenceSpec, type Finding, type Rules, type ShedSpec, type SiteContext } from "./jurisdiction";
import type { Lot } from "./lot";
import { insideLot } from "./raleigh";

export const APEX_SOURCE = "Town of Apex Unified Development Ordinance (amended through 2026-08-25), read 2026-12-11";

/** Single-family house setbacks (UDO 5.1.1). */
const DISTRICTS: Record<string, { front: number; side: number; rear: number; corner: number }> = {
  RA: { front: 30, side: 15, rear: 25, corner: 15 },
  RR: { front: 40, side: 15, rear: 25, corner: 15 },
  LD: { front: 25, side: 8, rear: 25, corner: 18 },
  MD: { front: 25, side: 6, rear: 20, corner: 15 },
  HDSF: { front: 15, side: 8, rear: 15, corner: 15 },
};

/** "HD SF-CZ" -> "HDSF", "LD-CU" -> "LD". */
export const apexDistrict = (zoning: string | null) => (zoning ?? "").toUpperCase().replace(/\s+/g, "").replace(/-(CU|CZ)$/, "");
/**
 * Planned Unit Development (PUD-CZ/CU): its PD Plan can vary only the district dimensions (Table 5.1.4) and has to
 * meet the UDO's other dimensional standards (2.3.4.A.3.a.iii), so the accessory structure rules of 5.2.7 apply.
 * The house's setbacks come from the PD Plan, which PermitDo can't read; HD SF's stand in.
 */
export const isApexPud = (zoning: string | null) => /^PUD/i.test((zoning ?? "").trim());
const districtOf = (zoning: string | null) => (isApexPud(zoning) ? DISTRICTS.HDSF : (DISTRICTS[apexDistrict(zoning)] ?? DISTRICTS.LD));
const PUD_NOTE: Finding = {
  ok: true,
  level: "warn",
  message: "This lot is in a planned unit development (PUD). Its PD Plan sets the house setbacks and can add conditions; Apex's accessory structure and fence rules still apply. PermitDo checked those; check the PD Plan or ask Apex Planning (919-249-3426)",
  cite: "Apex UDO 2.3.4.A.3",
};

const SIDE_REAR = 5;
const FROM_HOUSE = 10;
const FRONT_YARD_MIN = 60;
const CORNER = 10;

function distToRing(rect: FrameRect, ring: Pt[]) {
  return Math.min(...ring.map((p, i) => rectToSegment(rect, p, ring[(i + 1) % ring.length])));
}
/** Area of the rectangle inside the strip v >= v0. */
const areaBehind = (r: FrameRect, v0: number) => Math.max(0, r.u1 - r.u0) * Math.max(0, r.v1 - Math.max(r.v0, v0));

export function apexShed(lot: Lot, rect: FrameRect, s: ShedSpec, ctx: SiteContext): Finding[] {
  const d = districtOf(ctx.zoning);
  const out: Finding[] = [];
  const inside = rectCorners(rect).every((c) => insideLot(lot, c));
  out.push({ ok: inside, level: inside ? "pass" : "fail", message: inside ? "Inside the lot lines" : "Part of the shed is outside the lot lines", cite: "Lot lines from Wake County GIS" });
  const overlap = clearOfBuildings(lot, rect);
  if (overlap) out.push(overlap);

  for (const kind of ["side", "rear"] as const) {
    const ds = lot.sides.filter((x) => x.kind === kind).map((x) => rectToSegment(rect, x.a, x.b));
    if (!ds.length) continue;
    const dist = Math.min(...ds);
    const ok = dist + 0.05 >= SIDE_REAR;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(dist)} ft from the ${kind} lot line; needs at least ${SIDE_REAR} ft`, cite: "Apex UDO 5.2.7.D" });
  }
  const streets = lot.sides.filter((x) => x.kind === "street").map((x) => rectToSegment(rect, x.a, x.b));
  if (streets.length) {
    const dist = Math.min(...streets);
    const ok = dist + 0.05 >= CORNER;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(dist)} ft from the side street; needs at least ${CORNER} ft on a corner lot`, cite: "Apex UDO 5.2.7.C" });
  }

  const front = Math.min(...lot.sides.filter((x) => x.kind === "front").map((x) => rectToSegment(rect, x.a, x.b)));
  if (lot.house) {
    const toHouse = distToRing(rect, lot.house.ring);
    const ok = toHouse + 0.05 >= FROM_HOUSE;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(toHouse)} ft from the house; needs at least ${FROM_HOUSE} ft`, cite: "Apex UDO 5.2.7.B.1" });
    if (rect.v0 + 0.05 < lot.house.v0) {
      const okF = front + 0.05 >= FRONT_YARD_MIN;
      out.push({ ok: okF, level: okF ? "pass" : "fail", message: okF ? `In the front yard and ${fmtFt(front)} ft from the front lot line, past the ${FRONT_YARD_MIN} ft needed there` : `${fmtFt(lot.house.v0 - rect.v0)} ft in front of the front wall of the house and ${fmtFt(front)} ft from the front lot line; a shed in the front yard needs at least ${FRONT_YARD_MIN} ft from the front lot line`, cite: "Apex UDO 5.2.7.B.2" });
    } else {
      out.push({ ok: true, level: "pass", message: "In the side or rear yard, at or behind the front of the house", cite: "Apex UDO 5.2.7.B.2" });
    }
  } else {
    const okF = front + 0.05 >= Math.min(FRONT_YARD_MIN, d.front);
    out.push({
      ok: okF,
      level: !okF ? "fail" : front >= FRONT_YARD_MIN ? "pass" : "warn",
      message: !okF
        ? `${fmtFt(front)} ft from the front lot line; needs at least ${d.front} ft (the house setback), and ${FRONT_YARD_MIN} ft if it's in front of the house`
        : front >= FRONT_YARD_MIN
          ? `${fmtFt(front)} ft from the front lot line, past the ${FRONT_YARD_MIN} ft needed even in a front yard`
          : `The building map doesn't show this house. The shed has to be behind the front of the house (or ${FRONT_YARD_MIN} ft from the front lot line) and at least ${FROM_HOUSE} ft from the house; check on site`,
      cite: "Apex UDO 5.2.7.B",
    });
  }

  // 35% of the required rear yard (the strip the rear setback covers).
  const stripV = lot.maxV - d.rear;
  const yardArea = (lot.maxU - lot.minU) * d.rear;
  const inYard = areaBehind(rect, stripV) + (lot.house ? lot.others.reduce((sum, b) => sum + (b.v1 > stripV ? (b.area * (b.v1 - Math.max(b.v0, stripV))) / Math.max(1, b.v1 - b.v0) : 0), 0) : 0);
  if (inYard > 0 && yardArea > 0) {
    const ok = inYard <= yardArea * 0.35;
    out.push({ ok, level: ok ? "pass" : "fail", message: `About ${Math.round(inYard)} sq ft of outbuildings in the required rear yard (the back ${d.rear} ft); the limit is 35% of it, about ${Math.round(yardArea * 0.35)} sq ft`, cite: "Apex UDO 5.2.7.B.1" });
  }

  out.push(
    s.height <= 15
      ? { ok: true, level: "pass", message: `${fmtFt(s.height)} ft tall; a shed can be up to 5 ft taller than the house`, cite: "Apex UDO 5.2.7 (height)" }
      : { ok: true, level: "warn", message: `${fmtFt(s.height)} ft tall. A shed can be at most 5 ft taller than the house; confirm the house is at least ${fmtFt(s.height - 5)} ft tall`, cite: "Apex UDO 5.2.7 (height)" },
  );
  if (ctx.heatedArea) {
    const ok = s.width * s.depth <= ctx.heatedArea * 0.25;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(s.width * s.depth)} sq ft; an accessory use can be at most 25% of the house's ${Math.round(ctx.heatedArea).toLocaleString("en-US")} sq ft (${Math.round(ctx.heatedArea * 0.25)})`, cite: "Apex UDO 4.5.2.A" });
  }
  if (Math.max(s.width, s.depth) > 12) out.push({ ok: true, level: "warn", message: "Over 12 by 12 ft, so it has to be built of materials and colors similar to the house", cite: "Apex UDO 4.5.3.B" });
  if (!lot.house) out.push({ ok: true, level: "warn", message: "The building map doesn't show this house, so outbuildings already on the lot aren't counted; confirm on site", cite: "Apex UDO 5.2.7.B.1" });
  out.push({ ok: true, level: "warn", message: "Keep the shed out of any easement, and at least 5 ft from any buffer or protected area. Check the survey and plat", cite: "Apex UDO 5.2.2.B.4" });
  if (isApexPud(ctx.zoning)) out.push(PUD_NOTE);
  else if (/-(CU|CZ)$/i.test(ctx.zoning ?? "")) out.push({ ok: true, level: "warn", message: `This lot is in a conditional district (${ctx.zoning}); its approved conditions can add rules. Check with Apex Planning (919-249-3426)`, cite: "Apex UDO 2.3.3 (conditional zoning)" });
  return out;
}

export function apexShedPermit(s: ShedSpec): { kind: "building" | "none"; message: string } {
  return Math.max(s.width, s.depth, s.height) > 12
    ? { kind: "building", message: "Over 12 ft in a dimension, so it needs a building permit from Apex Inspections, with a plot plan" }
    : { kind: "none", message: "12 ft or less in every direction, so Apex doesn't need a permit for it; it still has to meet the rules" };
}

/** Front yard: from the street to the front of the house. */
const inFrontYard = (lot: Lot, p: Pt, frontDepth: number) => (lot.house ? p.y < lot.house.v0 - 0.5 : p.y < frontDepth);

export function apexFence(lot: Lot, segs: FenceSegment[], f: FenceSpec, ctx: SiteContext): { findings: Finding[]; streetSegments: number[] } {
  const d = districtOf(ctx.zoning);
  const out: Finding[] = [];
  const streetSegments: number[] = [];
  segs.forEach((g, i) => {
    const pts = [0.1, 0.5, 0.9].map((t) => ({ x: g.a.x + (g.b.x - g.a.x) * t, y: g.a.y + (g.b.y - g.a.y) * t }));
    if (pts.some((p) => inFrontYard(lot, p, d.front))) streetSegments.push(i);
  });
  const okH = f.height <= 7;
  out.push({ ok: okH, level: okH ? "pass" : "fail", message: okH ? `${fmtFt(f.height)} ft; fences can be up to 7 ft` : `${fmtFt(f.height)} ft is over Apex's 7 ft limit for fences`, cite: "Apex UDO 8.2.7.B.1" });
  if (streetSegments.length) {
    const ok = f.height <= 4;
    out.push({ ok, level: ok ? "pass" : "fail", message: `Part of the fence is in the front yard, where fences can be at most 48 inches; this one is ${fmtFt(f.height)} ft`, cite: "Apex UDO 8.2.7.B.2" });
    if (f.style === "chain_link") out.push({ ok: false, level: "fail", message: "Chain-link isn't allowed in the front yard, only in side and rear yards", cite: "Apex UDO 8.2.7.A.4.b" });
  }
  if (!lot.house) out.push({ ok: true, level: "warn", message: `The building map doesn't show this house, so the front yard was taken as the first ${d.front} ft from the street. The 48 inch limit applies all the way back to the front of the house; check on site`, cite: "Apex UDO 8.2.7.B.2" });
  out.push({ ok: true, level: "warn", message: "The finished side faces out, toward the street and the neighbors. Along a major or minor thoroughfare, add visual interest (posts with finials, setback changes or plants every 20 ft)", cite: "Apex UDO 8.2.7.A, C" });
  out.push({ ok: true, level: "warn", message: "Fences can't go in riparian buffers, and only go in other buffers as part of an approved plan. Check the survey and plat", cite: "Apex UDO 8.2.7.E" });
  if (isApexPud(ctx.zoning)) out.push(PUD_NOTE);
  return { findings: out, streetSegments };
}

export const APEX: Rules = {
  code: "AP",
  name: "Apex",
  ordinance: "the Town of Apex Unified Development Ordinance",
  source: APEX_SOURCE,
  unsupportedZoning(z) {
    if (!z) return null;
    return DISTRICTS[apexDistrict(z)] || isApexPud(z) ? null : "PermitDo covers houses in Apex's single-family districts (RA, RR, LD, MD, HD SF) and planned unit developments (PUD) so far.";
  },
  checkShed: apexShed,
  shedPermit: apexShedPermit,
  checkFence: apexFence,
  fencePermit: "Apex doesn't need a permit for a residential fence (retaining walls over 4 ft do)",
  noFencePermit: true,
  filing: {
    shed: [
      "Apex needs a building permit only for a shed over 12 ft in any dimension. If this one needs it, apply with Apex Inspections and Permitting in the MyServices portal (apexnc.org) and attach this site plan as the plot plan.",
      "If it doesn't, keep this plan with the job to show the shed meets the ordinance. Zoning questions: 919-249-3426.",
    ],
    fence: ["Apex doesn't need a permit for a residential fence. Keep this plan with the job to show the fence meets the ordinance.", "If the subdivision has an HOA, get its approval before building."],
  },
  byHand: {
    shed: ["Any easements, buffers or wetlands on the lot, from the survey or plat (Apex wants them on the plot plan)", "Your signature on Apex's building permit application, if one is needed"],
    fence: ["Any easements or buffers along the lot lines, from the survey or plat"],
  },
  dataNote: "Lot lines are from Wake County GIS and buildings from FEMA's USA Structures map, not a survey. Check this plan against the property survey and attach both.",
  form: null,
  facts(type, _lot, s, ctx) {
    const d = DISTRICTS[apexDistrict(ctx.zoning)];
    const out = [`Rules are from the ${APEX_SOURCE}. PermitDo covers detached houses in Apex's RA, RR, LD, MD and HD SF districts (and their conditional versions) and in planned unit developments (PUD).`];
    if (isApexPud(ctx.zoning)) out.push("This lot is in a planned unit development (PUD). Its PD Plan sets the house setbacks, but Apex's accessory structure rules (5.2.7) and fence rules (8.2.7) still apply (UDO 2.3.4).");
    if (type !== "fence") {
      out.push(
        "Sheds in Apex (UDO 5.2.7): at least 5 ft from side and rear lot lines, at least 10 ft from the house, at least 10 ft from a side street on a corner lot, and in front of the house only if at least 60 ft from the front lot line. No more than 35% of the required yard it's in, and no more than 5 ft taller than the house. An accessory use is at most 25% of the house's square footage (4.5.2). Over 12 by 12 ft, similar materials and colors to the house.",
        "Permits: Apex needs a building permit, with a plot plan, only for a shed over 12 ft in any dimension.",
      );
      if (d) out.push(`This lot is ${ctx.zoning}: the house setbacks are ${d.front} ft front, ${d.side} ft side, ${d.rear} ft rear, ${d.corner} ft corner side.`);
      if (s) out.push(`This shed (${s.width} by ${s.depth} ft, ${s.height} ft tall): ${apexShedPermit(s).message}.`);
    }
    if (type !== "shed") out.push("Fences in Apex (UDO 8.2.7): 7 ft at most, 48 inches at most in the front yard (street to the front of the house), chain-link only in side and rear yards, finished side out. No permit needed.");
    return out;
  },
};
