/**
 * Town of Fuquay-Varina rules for sheds (accessory structures) and fences at detached houses, from the
 * Fuquay-Varina Land Development Ordinance (LDO, Part 9 of the Town Code; the copy read was the one amended
 * 2026-05-04). Code decides pass/fail; every finding cites its section.
 *
 * - Permits, 9-1255.p.1.G.i: a building permit for every accessory structure, whatever its size; zoning is
 *   checked with it.
 * - Sheds, 9-1255.p.1.G and 9-1302:
 *   - at least 8 ft from side and rear lot lines (9-1302.c, d); a shed within 10 ft of the house counts as
 *     attached and needs the house's own side and rear setbacks (9-1301.(8), 9-1255.p.1.G.v.4);
 *   - in the side or rear yard, in line with or behind the front of the house (9-1302.b, G.v.3);
 *   - corner lots: the district's side setback plus 10 ft from the street side (G.v.2);
 *   - no taller than the house (G.v.1);
 *   - at most 3 accessory structures on lots of 0.3 acres or more inside town limits, 2 on smaller lots, no
 *     limit in the ETJ (G.ii);
 *   - all of them together at most 10% of the lot, or 5% on lots of an acre or more (G.iii).
 * - Fences, 9-1303.c: at most 4 ft and not opaque in the front yard (street to the front of the house); at
 *   most 6 ft in side and rear yards inside town limits, no limit in the ETJ. Not in easements (9-1303.b.1).
 *   The LDO lists no permit for a residential fence.
 *
 * Inside town limits vs the ETJ comes from the parcel's city code (blank in the ETJ). Not covered (said in the
 * output instead of guessed): PUD, TCR and form-based districts, easements and buffers (need the plat),
 * the house's height, floodplain, HOA rules.
 */
import { rectCorners, rectToSegment, type FrameRect, type Pt } from "./geometry";
import { fmtFt, type FenceSegment, type FenceSpec, type Finding, type Rules, type ShedSpec, type SiteContext } from "./jurisdiction";
import type { Lot } from "./lot";
import { insideLot } from "./raleigh";

export const FUQUAY_SOURCE = "Town of Fuquay-Varina Land Development Ordinance (amended 2026-05-04), read 2026-12-11";

/** House setbacks by district (LDO 9-1300, Table: Dimensions & Standards). */
const DISTRICTS: Record<string, { front: number; side: number; rear: number }> = {
  RC: { front: 40, side: 25, rear: 25 },
  RA: { front: 35, side: 15, rear: 30 },
  RLD: { front: 30, side: 10, rear: 30 },
  RMD: { front: 30, side: 8, rear: 30 },
  RHD: { front: 25, side: 8, rear: 25 },
};

/** "RLD-CZD" (a conditional zoning district) -> "RLD". */
export const fuquayDistrict = (zoning: string | null) => (zoning ?? "").toUpperCase().replace(/\s+/g, "").replace(/-CZD$/, "");

const ACCESSORY_SETBACK = 8;
const ATTACHED_WITHIN = 10;
const CORNER_EXTRA = 10;
const SMALL_LOT_SQFT = 0.3 * 43560;
const ACRE = 43560;

/** Shortest distance from the shed to a building outline (0 when they overlap). */
function distToBuilding(rect: FrameRect, ring: Pt[]): number {
  const corners = rectCorners(rect);
  const inside = (p: Pt) => p.x > rect.u0 && p.x < rect.u1 && p.y > rect.v0 && p.y < rect.v1;
  const crossing = ring.some(inside) || corners.some((c) => pointIn(ring, c));
  if (crossing) return 0;
  return Math.min(...ring.map((p, i) => rectToSegment(rect, p, ring[(i + 1) % ring.length])));
}
function pointIn(ring: Pt[], p: Pt) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** A shed can't sit on top of a building that's already there. Shared by the towns that don't set a separation. */
export function clearOfBuildings(lot: Lot, rect: FrameRect): Finding | null {
  const hit = [lot.house, ...lot.others].some((b) => b && distToBuilding(rect, b.ring) < 0.5);
  return hit ? { ok: false, level: "fail", message: "Overlaps a building already on the lot (0 ft from the nearest building)", cite: "Building outlines on the map" } : null;
}

export function fuquayShed(lot: Lot, rect: FrameRect, s: ShedSpec, ctx: SiteContext): Finding[] {
  const d = DISTRICTS[fuquayDistrict(ctx.zoning)] ?? DISTRICTS.RLD;
  const inTown = ctx.inTownLimits !== false;
  const out: Finding[] = [];
  const inside = rectCorners(rect).every((c) => insideLot(lot, c));
  out.push({ ok: inside, level: inside ? "pass" : "fail", message: inside ? "Inside the lot lines" : "Part of the shed is outside the lot lines", cite: "Lot lines from Wake County GIS" });
  const overlap = clearOfBuildings(lot, rect);
  if (overlap) out.push(overlap);

  // Within 10 ft of the house it counts as attached and takes the house's setbacks.
  const toHouse = lot.house ? distToBuilding(rect, lot.house.ring) : Infinity;
  const attached = toHouse <= ATTACHED_WITHIN;
  if (attached && toHouse > 0) {
    out.push({ ok: true, level: "warn", message: `${fmtFt(toHouse)} ft from the house, so Fuquay-Varina treats it as attached: it needs the house's setbacks (${d.side} ft side, ${d.rear} ft rear). More than ${ATTACHED_WITHIN} ft away, 8 ft is enough`, cite: "Fuquay-Varina LDO 9-1301.(8)" });
  }
  const side = attached ? d.side : ACCESSORY_SETBACK;
  const rear = attached ? d.rear : ACCESSORY_SETBACK;
  const minTo = (kind: "side" | "rear" | "street") => {
    const ds = lot.sides.filter((x) => x.kind === kind).map((x) => rectToSegment(rect, x.a, x.b));
    return ds.length ? Math.min(...ds) : null;
  };
  for (const [kind, need, label, cite] of [
    ["side", side, "side lot line", attached ? "Fuquay-Varina LDO 9-1300 table (house setback)" : "Fuquay-Varina LDO 9-1302.d"],
    ["rear", rear, "rear lot line", attached ? "Fuquay-Varina LDO 9-1300 table (house setback)" : "Fuquay-Varina LDO 9-1302.c"],
    ["street", d.side + CORNER_EXTRA, "side street", "Fuquay-Varina LDO 9-1255.p.1.G.v.2"],
  ] as const) {
    const dist = minTo(kind);
    if (dist === null) continue;
    const ok = dist + 0.05 >= need;
    out.push({ ok, level: ok ? "pass" : "fail", message: `${fmtFt(dist)} ft from the ${label}; needs at least ${need} ft`, cite });
  }

  if (lot.house) {
    const ok = rect.v0 + 0.05 >= lot.house.v0;
    out.push({ ok, level: ok ? "pass" : "fail", message: ok ? "In the side or rear yard, at or behind the front of the house" : `${fmtFt(lot.house.v0 - rect.v0)} ft in front of the front wall of the house; it has to be at or behind it`, cite: "Fuquay-Varina LDO 9-1255.p.1.G.v.3" });
  } else {
    const dist = Math.min(...lot.sides.filter((x) => x.kind === "front").map((x) => rectToSegment(rect, x.a, x.b)));
    const ok = dist + 0.05 >= d.front;
    out.push({ ok, level: ok ? "warn" : "fail", message: ok ? `The building map doesn't show this house. The shed is ${fmtFt(dist)} ft from the front lot line, past the ${d.front} ft front setback, but it also has to be at or behind the front of the house; confirm on site` : `${fmtFt(dist)} ft from the front lot line; needs at least ${d.front} ft, and at or behind the front of the house`, cite: "Fuquay-Varina LDO 9-1255.p.1.G.v.3" });
  }

  out.push({ ok: true, level: "warn", message: `${fmtFt(s.height)} ft tall. A shed can't be taller than the house; confirm the house is taller`, cite: "Fuquay-Varina LDO 9-1255.p.1.G.v.1" });

  if (!inTown) {
    out.push({ ok: true, level: "pass", message: "Outside town limits (Fuquay-Varina's ETJ): no limit on the number of accessory structures", cite: "Fuquay-Varina LDO 9-1255.p.1.G.ii" });
  } else {
    const max = lot.areaSqft >= SMALL_LOT_SQFT ? 3 : 2;
    const why = lot.areaSqft >= SMALL_LOT_SQFT ? "lots of 0.3 acres or more" : "lots under 0.3 acres";
    if (lot.house) {
      const count = lot.others.length + 1;
      const ok = count <= max;
      out.push({ ok, level: ok ? "pass" : "fail", message: lot.others.length ? `${lot.others.length} other outbuilding${lot.others.length > 1 ? "s" : ""} already on the map, so this would be ${count}; the limit is ${max} on ${why}` : `The only outbuilding on the lot; the limit is ${max} on ${why}`, cite: "Fuquay-Varina LDO 9-1255.p.1.G.ii" });
    } else {
      out.push({ ok: true, level: "warn", message: `The building map doesn't show this house, so existing sheds aren't counted. Fuquay-Varina allows ${max} accessory structures on ${why} (pools, gazebos and detached garages count); confirm on site`, cite: "Fuquay-Varina LDO 9-1255.p.1.G.ii" });
    }
  }

  const pct = lot.areaSqft >= ACRE ? 0.05 : 0.1;
  const cap = lot.areaSqft * pct;
  const existing = lot.house ? lot.others.reduce((sum, b) => sum + b.area, 0) : 0;
  const total = s.width * s.depth + existing;
  const okA = total <= cap;
  out.push({
    ok: okA,
    level: okA ? "pass" : "fail",
    message: `${existing ? `${fmtFt(s.width * s.depth)} sq ft plus about ${Math.round(existing)} sq ft of outbuildings already on the lot is ${Math.round(total)} sq ft` : `${fmtFt(s.width * s.depth)} sq ft`}; all accessory structures together can be at most ${pct * 100}% of the lot (${Math.round(cap).toLocaleString("en-US")} sq ft), counting everything under roof`,
    cite: "Fuquay-Varina LDO 9-1255.p.1.G.iii",
  });

  out.push({ ok: true, level: "warn", message: "Keep the shed out of any easement or required landscape buffer along the lot lines. Check the survey and the subdivision plat", cite: "Fuquay-Varina LDO 9-1303.b; Article O" });
  if (/-CZD$/i.test(ctx.zoning ?? "")) out.push({ ok: true, level: "warn", message: `This lot is in a conditional zoning district (${ctx.zoning}); its approved conditions can add rules. Check with Fuquay-Varina Planning`, cite: "Fuquay-Varina LDO Article Q (conditional zoning)" });
  return out;
}

export function fuquayShedPermit(): { kind: "building"; message: string } {
  return { kind: "building", message: "Fuquay-Varina needs a building permit for every shed, whatever its size; zoning is checked with it" };
}

/** Front yard: from the street to the front plane of the house (9-1303.c.1). */
function inFrontYard(lot: Lot, p: Pt, frontDepth: number): boolean {
  return lot.house ? p.y < lot.house.v0 - 0.5 : p.y < frontDepth;
}

export function fuquayFence(lot: Lot, segs: FenceSegment[], f: FenceSpec, ctx: SiteContext): { findings: Finding[]; streetSegments: number[] } {
  const d = DISTRICTS[fuquayDistrict(ctx.zoning)] ?? DISTRICTS.RLD;
  const inTown = ctx.inTownLimits !== false;
  const out: Finding[] = [];
  const streetSegments: number[] = [];
  segs.forEach((g, i) => {
    const pts = [0.1, 0.5, 0.9].map((t) => ({ x: g.a.x + (g.b.x - g.a.x) * t, y: g.a.y + (g.b.y - g.a.y) * t }));
    if (pts.some((p) => inFrontYard(lot, p, d.front))) streetSegments.push(i);
  });
  if (streetSegments.length) {
    const okH = f.height <= 4;
    out.push({ ok: okH, level: okH ? "pass" : "fail", message: `Part of the fence is in the front yard, where fences can be at most 4 ft; this one is ${fmtFt(f.height)} ft`, cite: "Fuquay-Varina LDO 9-1303.c.1" });
    if (f.style === "privacy") out.push({ ok: false, level: "fail", message: "Privacy (opaque) fences aren't allowed in the front yard; use an open style like picket", cite: "Fuquay-Varina LDO 9-1303.c.1" });
    if (f.style === "other") out.push({ ok: true, level: "warn", message: "Fences in the front yard can't be opaque; make sure this style is open", cite: "Fuquay-Varina LDO 9-1303.c.1" });
  }
  if (segs.length > streetSegments.length) {
    if (inTown) {
      const ok = f.height <= 6;
      out.push({ ok, level: ok ? "pass" : "fail", message: ok ? `${fmtFt(f.height)} ft in the side and rear yards; the limit is 6 ft` : `${fmtFt(f.height)} ft is over the 6 ft limit for side and rear yards`, cite: "Fuquay-Varina LDO 9-1303.c.2.A" });
    } else {
      out.push({ ok: true, level: "pass", message: `Outside town limits (Fuquay-Varina's ETJ): no height limit in side and rear yards (${fmtFt(f.height)} ft)`, cite: "Fuquay-Varina LDO 9-1303.c.2.B" });
    }
  }
  if (inTown && f.style === "chain_link") out.push({ ok: true, level: "warn", message: "Inside town limits, chain-link has to be vinyl-coated or powder-coated in black or green", cite: "Fuquay-Varina LDO 9-1303.a.1" });
  out.push({ ok: true, level: "warn", message: "The finished side faces out, toward the street and the neighbors", cite: "Fuquay-Varina LDO 9-1303.a" });
  if (!lot.house) out.push({ ok: true, level: "warn", message: `The building map doesn't show this house, so the front yard was taken as the first ${d.front} ft from the street. The 4 ft limit applies all the way back to the front of the house; check on site`, cite: "Fuquay-Varina LDO 9-1303.c.1" });
  out.push({ ok: true, level: "warn", message: "Fences can't go in an easement. If the lot has a landscape buffer along the side or rear line (shown on the subdivision plat), the fence has to stay 8 ft off that line", cite: "Fuquay-Varina LDO 9-1303.b.1" });
  return { findings: out, streetSegments };
}

export const FUQUAY: Rules = {
  code: "FV",
  name: "Fuquay-Varina",
  ordinance: "the Town of Fuquay-Varina Land Development Ordinance",
  source: FUQUAY_SOURCE,
  unsupportedZoning(z) {
    if (!z) return null;
    return DISTRICTS[fuquayDistrict(z)] ? null : "PermitDo covers houses in Fuquay-Varina's residential districts (RC, RA, RLD, RMD, RHD) so far. Planned developments (PUD) and form-based districts have their own rules.";
  },
  checkShed: fuquayShed,
  shedPermit: fuquayShedPermit,
  checkFence: fuquayFence,
  fencePermit: "Fuquay-Varina's ordinance doesn't list a permit for a residential fence, but the fence still has to meet it",
  noFencePermit: true,
  filing: {
    shed: [
      "Apply for a building permit with the Town of Fuquay-Varina Inspections Department (fuquay-varina.org, Inspections). Every shed needs one, whatever its size.",
      "Attach this site plan and the property survey with the shed drawn on it. Zoning is checked as part of the building permit.",
    ],
    fence: [
      "Fuquay-Varina's ordinance doesn't list a permit for a residential fence. Keep this plan with the job to show the fence meets the ordinance.",
      "If the subdivision has an HOA, get its approval before building.",
    ],
  },
  byHand: {
    shed: ["The property owner's email and phone, if you have them", "Your signature on Fuquay-Varina's building permit application", "Any easements or landscape buffers along the lot lines, from the survey or plat"],
    fence: ["Any easements or landscape buffers along the lot lines, from the survey or plat"],
  },
  dataNote: "Lot lines are from Wake County GIS and buildings from FEMA's USA Structures map, not a survey. Check this plan against the property survey and attach both.",
  form: null,
  facts(type, _lot, s, ctx) {
    const d = DISTRICTS[fuquayDistrict(ctx.zoning)];
    const where = ctx.inTownLimits === false ? " This lot is outside town limits, in Fuquay-Varina's ETJ." : ctx.inTownLimits ? " This lot is inside town limits." : "";
    const out = [`Rules are from the ${FUQUAY_SOURCE}. PermitDo covers detached houses in Fuquay-Varina's RC, RA, RLD, RMD and RHD districts (and their conditional versions), inside town limits and in the ETJ.${where}`];
    if (type !== "fence") {
      out.push(
        "Sheds in Fuquay-Varina (LDO 9-1255.p.1.G and 9-1302): at least 8 ft from side and rear lot lines; in the side or rear yard, at or behind the front of the house; no taller than the house; on a corner lot, the district's side setback plus 10 ft from the street side. A shed within 10 ft of the house counts as attached and needs the house's own setbacks.",
        "Count and size: inside town limits, at most 3 accessory structures on lots of 0.3 acres or more and 2 on smaller lots (no limit in the ETJ). All of them together at most 10% of the lot, or 5% on lots of an acre or more, counting everything under roof.",
        `House setbacks (front/side/rear): RC 40/25/25, RA 35/15/30, RLD 30/10/30, RMD 30/8/30, RHD 25/8/25.${d ? ` This lot is ${ctx.zoning}: ${d.front} ft front, ${d.side} ft side, ${d.rear} ft rear, so ${d.side + CORNER_EXTRA} ft from a side street.` : ""}`,
        "Permits: Fuquay-Varina needs a building permit for every shed, whatever its size (LDO 9-1255.p.1.G.i).",
      );
      if (s) out.push(`This shed (${s.width} by ${s.depth} ft, ${s.height} ft tall) needs a building permit.`);
    }
    if (type !== "shed") {
      out.push(
        "Fences in Fuquay-Varina (LDO 9-1303): in the front yard (street to the front of the house) at most 4 ft and not opaque. In side and rear yards at most 6 ft inside town limits, no limit in the ETJ. Inside town limits, chain-link has to be coated black or green. The finished side faces out.",
        "Fences can't go in an easement, and stay 8 ft off a side or rear line that has a landscape buffer. The ordinance lists no permit for a residential fence.",
      );
    }
    return out;
  },
};
